/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import type { IHandlerInfo } from '@blackcube/dcore';
import { phpJsonEncode } from '@blackcube/php-js-toolkit';
import type { IErrorCodes, IHandlerClass, SsrRouteProvider } from '@blackcube/ssr';
import { Injectable, Logger } from '@nestjs/common';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import { CMS_PARAMETERS_METADATA } from '../decorators/cms.decorators';
import { ROUTING_HANDLER_METADATA } from '../decorators/routing-handler.decorator';
import { CmsParameterType } from '../enums/cms-parameter.enums';
import type { ICmsParameter, IExploredHandler, IRoutingHandlerOptions } from '../interfaces/routing-handler.interfaces';

/**
 * Finds the handlers decorated with `@RoutingHandler()` among the providers of the application, and analyzes a
 * handler for the registry of `@blackcube/ssr`.
 *
 * The PHP scans source files and reads the attributes and the types of the parameters by reflection
 * (`Blackcube\Ssr\Services\SsrRouteProvider::doScanAll()`, `analyzeMethod()`, `extractCmsTypes()`). Here the
 * providers Nest holds are read once, when the registry is built: no file is scanned, nothing is cached.
 */
@Injectable()
export class HandlerExplorer {
    /** The handler classes by their name: the registry and the descriptors of dcore name a class, the dispatch needs it. */
    protected readonly handlerClasses = new Map<string, IHandlerClass>();

    protected readonly logger = new Logger(HandlerExplorer.name);

    constructor(
        protected readonly discoveryService: DiscoveryService,
        protected readonly metadataScanner: MetadataScanner,
    ) {
    }

    /**
     * The analysis of a handler: the name of its class, the mode `method`, its method, and what the decorated
     * parameters of the method are given, in the order of the parameters. `@CmsException()` is read for an error
     * handler only.
     *
     * @throws Error when the class has no such method
     */
    analyze(handlerClass: IHandlerClass, method: string, errorHandler: boolean): IHandlerInfo {
        if (typeof (handlerClass.prototype as Record<string, unknown>)[method] !== 'function') {
            throw new Error(`Method ${handlerClass.name}::${method}() does not exist`);
        }

        this.register(handlerClass);

        const declared = Reflect.getMetadata(CMS_PARAMETERS_METADATA, handlerClass, method) as ICmsParameter[] | undefined;

        return {
            class: handlerClass.name,
            mode: 'method',
            method,
            expects: [...(declared ?? [])]
                .sort((first, second) => first.index - second.index)
                .map((parameter) => parameter.type)
                .filter((type) => errorHandler === true || type !== CmsParameterType.EXCEPTION),
        };
    }

    /**
     * Adds to the registry every decorated handler of the providers of the application: a handler with a status
     * code or a valid range is an error handler, any other is the handler of a route.
     */
    explore(routeProvider: SsrRouteProvider): void {
        const handlerClasses = new Set<IHandlerClass>();

        for (const wrapper of this.discoveryService.getProviders()) {
            if (wrapper.isNotMetatype === false) {
                handlerClasses.add(wrapper.metatype as IHandlerClass);
            }
        }

        for (const handlerClass of handlerClasses) {
            for (const handler of this.exploreClass(handlerClass)) {
                routeProvider.add(handler.route, handler.handlerClass, handler.method, handler.errorCodes);
            }
        }
    }

    /**
     * The handler class of that name, `null` when no handler of that name was analyzed nor registered.
     */
    getHandlerClass(name: string): IHandlerClass | null {
        return this.handlerClasses.get(name) ?? null;
    }

    /**
     * Keeps a handler class under its name. An analyzed handler is registered; the binding registers the handlers of
     * its special routes.
     *
     * @throws Error when another class of the same name is registered: a handler is named by the name of its class
     */
    register(handlerClass: IHandlerClass): void {
        const registered = this.handlerClasses.get(handlerClass.name) ?? null;

        if (registered !== null && registered !== handlerClass) {
            throw new Error(`Two handler classes are named ${handlerClass.name}: a handler is named by the name of its class`);
        }

        this.handlerClasses.set(handlerClass.name, handlerClass);
    }

    /**
     * The decorated handlers of a class: the class itself first, then its methods.
     */
    protected exploreClass(handlerClass: IHandlerClass): IExploredHandler[] {
        const explored: IExploredHandler[] = [];
        const prototype = handlerClass.prototype as Record<string, object>;
        const classOptions = Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, handlerClass) as IRoutingHandlerOptions | undefined;

        if (classOptions !== undefined) {
            explored.push({
                route: classOptions.route,
                handlerClass,
                method: classOptions.method ?? 'handle',
                errorCodes: this.extractErrorCodes(classOptions),
            });
        }

        for (const method of this.metadataScanner.getAllMethodNames(prototype)) {
            const methodOptions = Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, prototype[method]) as IRoutingHandlerOptions | undefined;

            if (methodOptions !== undefined) {
                explored.push({
                    route: methodOptions.route,
                    handlerClass,
                    method,
                    errorCodes: this.extractErrorCodes(methodOptions),
                });
            }
        }

        return explored;
    }

    /**
     * The status codes an error handler answers, `null` for the handler of a normal route.
     *
     * An invalid range (not two values, or min > max) is logged and ignored: without a status code the route stays
     * a normal route (`Blackcube\Ssr\Attributes\RoutingHandler::__construct()`, `isErrorHandler()`).
     */
    protected extractErrorCodes(options: IRoutingHandlerOptions): IErrorCodes | null {
        const code = options.errorCode ?? null;
        const range = options.errorCodesRange ?? null;
        let min: number | null = null;
        let max: number | null = null;

        if (range !== null) {
            if (range.length !== 2 || range[0] > range[1]) {
                this.logger.error(`RoutingHandler: invalid errorCodesRange for route "${options.route}" — expected [min, max] with min <= max, got ${phpJsonEncode(range)}`);
            } else {
                [min, max] = range;
            }
        }

        return code !== null || (min !== null && max !== null) ? { code, min, max } : null;
    }
}
