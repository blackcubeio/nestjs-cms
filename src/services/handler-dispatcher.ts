/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import type { HandlerDescriptor, IHandlerData } from '@blackcube/dcore';
import { Injectable, type ParamData, type Type } from '@nestjs/common';
import {
    HEADERS_METADATA,
    HTTP_CODE_METADATA,
    RENDER_METADATA,
    ROUTE_ARGS_METADATA,
} from '@nestjs/common/constants.js';
import { RouteParamtypes } from '@nestjs/common/internal';
import { ApplicationConfig, ExternalContextCreator, HttpAdapterHost, ModuleRef } from '@nestjs/core';
import { ContextUtils } from '@nestjs/core/helpers/context-utils.js';
import { RouteParamsFactory } from '@nestjs/core/router/route-params-factory.js';
import type { NextFunction, Response } from 'express';
import type { IHandlerAnswer, IHandlerCall, IResponseHeader } from '../interfaces/handler-dispatcher.interfaces';
import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';
import { HandlerExplorer } from './handler-explorer';

/**
 * Calls a handler with what dcore resolved for it, and writes its answer
 * (`Blackcube\Ssr\PsrSsrRoutingMiddleware::dispatch()`).
 *
 * A handler is a method of a provider, written as a method of a Nest controller. Nest calls it
 * (`ExternalContextCreator`): its guards, its interceptors, its pipes and its filters run, `@Req()`, `@Res()`,
 * `@Query()`, `@Body()`... are given, and the `@Cms*()` parameters take the values dcore resolved. The answer is
 * written here as the router of Nest writes the one of a controller: the view of `@Render()` with the returned
 * value, otherwise the returned value itself, with the status of `@HttpCode()` and the headers of `@Header()`.
 * Nothing is written for a handler that takes `@Res()` or `@Next()` without `passthrough`: it answers itself.
 *
 * One mode, `method`: the instance is asked to Nest, the method of the descriptor is called — `handle` when the
 * descriptor names none.
 */
@Injectable()
export class HandlerDispatcher {
    /** The method called when a descriptor names none. */
    static readonly DEFAULT_METHOD = 'handle';

    protected readonly contextUtils = new ContextUtils();

    protected readonly handlerCalls = new Map<string, IHandlerCall>();

    protected readonly routeParamsFactory: RouteParamsFactory;

    constructor(
        applicationConfig: ApplicationConfig,
        protected readonly externalContextCreator: ExternalContextCreator,
        protected readonly handlerExplorer: HandlerExplorer,
        protected readonly httpAdapterHost: HttpAdapterHost,
        protected readonly moduleRef: ModuleRef,
    ) {
        this.routeParamsFactory = new RouteParamsFactory(applicationConfig);
    }

    /**
     * Call the handler of a descriptor without writing its answer.
     *
     * @param data what the handler is given, written on the request for the `@Cms*()` parameters
     * @param statusCode the status of an error page: it is set before the handler is called and replaces the one of
     *   `@HttpCode()`
     * @returns what is left to write (`write()`), `null` when the handler answered itself
     * @throws Error when the mode of the descriptor is not `method`, or when its class is not a known handler
     */
    async call(
        descriptor: HandlerDescriptor,
        data: IHandlerData,
        request: ISsrRequest,
        response: Response,
        next: NextFunction,
        statusCode: number | null = null,
    ): Promise<IHandlerAnswer | null> {
        const mode = descriptor.getMode();

        if (mode !== 'method') {
            throw new Error(`Unknown handler mode: ${mode}`);
        }

        const handlerClass = this.handlerExplorer.getHandlerClass(descriptor.getClass());

        if (handlerClass === null) {
            throw new Error(`Unknown handler class: ${descriptor.getClass()}`);
        }

        const method = descriptor.getMethod() ?? HandlerDispatcher.DEFAULT_METHOD;
        const instance = this.moduleRef.get<Record<string, (...values: unknown[]) => unknown>>(handlerClass as Type, { strict: false });
        const handlerCall = this.createHandlerCall(instance, handlerClass.name, method);

        request.handlerData = data;

        if (statusCode !== null) {
            response.status(statusCode);
        }

        const result = await handlerCall(request, response, next);
        let answer: IHandlerAnswer | null = null;

        if (this.isResponseHandled(instance, method) === false && response.headersSent === false) {
            const callback = instance[method];
            const declaredStatusCode = Reflect.getMetadata(HTTP_CODE_METADATA, callback) as number | undefined;

            answer = {
                callback,
                result,
                givenStatusCode: statusCode,
                statusCode: statusCode ?? declaredStatusCode ?? response.statusCode,
            };
        }

        return answer;
    }

    /**
     * Call the handler of a descriptor and write its answer (`call()`, then `write()`).
     */
    async dispatch(
        descriptor: HandlerDescriptor,
        data: IHandlerData,
        request: ISsrRequest,
        response: Response,
        next: NextFunction,
        statusCode: number | null = null,
    ): Promise<void> {
        const answer = await this.call(descriptor, data, request, response, next, statusCode);

        if (answer !== null) {
            await this.write(answer, response);
        }
    }

    /**
     * Write what a handler left to write.
     */
    async write(answer: IHandlerAnswer, response: Response): Promise<void> {
        await this.reply(answer.callback, answer.result, response, answer.givenStatusCode);
    }

    /**
     * The call of a handler method through Nest, built once for a class and a method.
     */
    protected createHandlerCall(
        instance: Record<string, (...values: unknown[]) => unknown>,
        className: string,
        method: string,
    ): IHandlerCall {
        const key = `${className}::${method}`;
        let handlerCall = this.handlerCalls.get(key) ?? null;

        if (handlerCall === null) {
            handlerCall = this.externalContextCreator.create(
                instance,
                instance[method],
                method,
                ROUTE_ARGS_METADATA,
                {
                    // Nest gives the arguments of the call as a list; its own factory of route parameters names them.
                    exchangeKeyForValue: (type: number, parameterData: ParamData, [req, res, nextFunction]: [ISsrRequest, Response, NextFunction]): unknown =>
                        this.routeParamsFactory.exchangeKeyForValue(type, parameterData as string, { req, res, next: nextFunction }),
                },
                undefined,
                undefined,
                { guards: true, interceptors: true, filters: true },
                'http',
            ) as IHandlerCall;
            this.handlerCalls.set(key, handlerCall);
        }

        return handlerCall;
    }

    /**
     * Whether the handler answers itself: it takes `@Res()` or `@Next()`, without `passthrough`
     * (`RouterExecutionContext.isResponseHandled()` of Nest).
     */
    protected isResponseHandled(instance: object, method: string): boolean {
        const parameters = this.contextUtils.reflectCallbackMetadata<Record<string, unknown> | undefined>(instance, method, ROUTE_ARGS_METADATA) ?? {};
        const takesResponse = Object.keys(parameters)
            .map((key) => Number(this.contextUtils.mapParamType(key)))
            .some((type) => type === Number(RouteParamtypes.RESPONSE) || type === Number(RouteParamtypes.NEXT));

        return takesResponse === true && this.contextUtils.reflectPassthrough(instance, method) === false;
    }

    /**
     * Write the answer of a handler: the given status or the one of `@HttpCode()`, the headers of `@Header()`, then
     * the view of `@Render()` with the returned value, or the returned value.
     */
    protected async reply(
        callback: (...values: unknown[]) => unknown,
        result: unknown,
        response: Response,
        givenStatusCode: number | null,
    ): Promise<void> {
        const httpAdapter = this.httpAdapterHost.httpAdapter;
        const statusCode = givenStatusCode ?? Reflect.getMetadata(HTTP_CODE_METADATA, callback) as number | undefined;
        const headers = (Reflect.getMetadata(HEADERS_METADATA, callback) ?? []) as IResponseHeader[];
        const view = Reflect.getMetadata(RENDER_METADATA, callback) as string | undefined;

        for (const header of headers) {
            httpAdapter.setHeader(response, header.name, typeof header.value === 'function' ? header.value() : header.value);
        }

        if (view !== undefined) {
            if (statusCode !== undefined) {
                httpAdapter.status(response, statusCode);
            }

            await httpAdapter.render(response, view, result);
        } else {
            await httpAdapter.reply(response, result, statusCode);
        }
    }
}
