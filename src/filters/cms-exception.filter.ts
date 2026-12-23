/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { Dcore, HandlerDescriptorFactory } from '@blackcube/dcore';
import { SsrRouteProvider } from '@blackcube/ssr';
import { type ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { NextFunction, Response } from 'express';
import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';
import { HandlerDispatcher } from '../services/handler-dispatcher';
import { LocaleManager } from '../services/locale-manager';
import { SsrRoutingMiddleware } from '../ssr-routing.middleware';

/**
 * The error pages of the CMS (`Blackcube\Ssr\YiiFallbackHandler`, `YiiThrowableResponseFactory`): a route nothing
 * answers — Nest throws a `NotFoundException` for it — and an error thrown while a request is answered are
 * answered by the error handler of their status, with the element of the CMS typed by its route, in the language of
 * the request when there is one. The language is read, it is not set.
 *
 * The status is the one the filter of Nest would answer: the status of an `HttpException`, the `statusCode` of an
 * HTTP error of a library, 500 for anything else. Without an error handler for that status, or without an element
 * for it, the filter of Nest answers (`BaseExceptionFilter`). It answers as well when the page of the CMS throws:
 * the failure is logged first.
 *
 * What the routing wrote for the page of the request is taken back: an error page carries the Xeo of its own
 * element, no JSON-LD and no markdown version.
 */
@Catch()
export class CmsExceptionFilter extends BaseExceptionFilter {
    protected readonly logger = new Logger(CmsExceptionFilter.name);

    constructor(
        protected readonly handlerDescriptorFactory: HandlerDescriptorFactory,
        protected readonly handlerDispatcher: HandlerDispatcher,
        protected readonly localeManager: LocaleManager,
        protected readonly routeProvider: SsrRouteProvider,
        protected readonly routingMiddleware: SsrRoutingMiddleware,
    ) {
        super();
    }

    /**
     * @throws the exception itself when it is thrown while the page of an error is built: it goes back to the call
     *   that builds that page, which logs it and lets Nest answer
     */
    catch(exception: unknown, host: ArgumentsHost): Promise<void> {
        if (host.getType() === 'http' && host.switchToHttp().getRequest<ISsrRequest>().errorPageException !== undefined) {
            throw exception;
        }

        return this.answer(exception, host);
    }

    /**
     * Answer an exception: the page of the CMS when there is one, else the answer of Nest. Outside the scope of
     * dcore of the request — an error thrown by the routing itself — the page is built in a scope of its own.
     */
    protected async answer(exception: unknown, host: ArgumentsHost): Promise<void> {
        let answered = false;

        if (host.getType() === 'http') {
            const http = host.switchToHttp();
            const request = http.getRequest<ISsrRequest>();
            const response = http.getResponse<Response>();
            const next = http.getNext<NextFunction>();

            if (response.headersSent === false) {
                this.routingMiddleware.resetDispatch(request, response);

                try {
                    answered = Dcore.memory() === null
                        ? await Dcore.scope(async () => await this.answerErrorPage(exception, request, response, next))
                        : await this.answerErrorPage(exception, request, response, next);
                } catch (error: unknown) {
                    this.logger.error(
                        'CMS error handler failed, default error page used instead',
                        error instanceof Error ? error.stack : String(error),
                    );
                }
            }
        }

        if (answered === false) {
            super.catch(exception, host);
        }
    }

    /**
     * Answer an exception with the page of the CMS of its status.
     *
     * @returns whether there is such a page
     */
    protected async answerErrorPage(exception: unknown, request: ISsrRequest, response: Response, next: NextFunction): Promise<boolean> {
        const statusCode = this.extractStatusCode(exception);
        const handlerInfo = this.routeProvider.getErrorHandlerInfo(statusCode);
        const descriptor = handlerInfo === null
            ? null
            : await this.handlerDescriptorFactory.fromError(handlerInfo.route, this.localeManager.get(request));

        if (descriptor !== null) {
            const data = await descriptor.getData();

            await this.routingMiddleware.prepareErrorDispatch(request, response, data);
            request.errorPageException = exception;

            try {
                await this.handlerDispatcher.dispatch(descriptor, [...Object.values(data), exception], request, response, next, statusCode);
            } finally {
                request.errorPageException = undefined;
            }
        }

        return descriptor !== null;
    }

    protected extractStatusCode(exception: unknown): number {
        let statusCode = 500;

        if (exception instanceof HttpException) {
            statusCode = exception.getStatus();
        } else if (this.isHttpError(exception) === true) {
            statusCode = exception.statusCode;
        }

        return statusCode;
    }
}
