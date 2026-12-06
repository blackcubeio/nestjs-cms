/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { HandlerDescriptorFactory } from '@blackcube/dcore';
import { type IHandlerClass, SsrRouteProvider } from '@blackcube/ssr';
import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import type { ISsrModuleOptions } from './interfaces/ssr-module.interfaces';
import { HandlerExplorer } from './services/handler-explorer';
import { ConfigurableModuleClass, SSR_MODULE_OPTIONS } from './ssr.module-definition';

/**
 * `@blackcube/ssr` in a NestJS application (`config/web/di.php` of the PHP package):
 * `SsrModule.forRoot({ ... })`, or `SsrModule.forRootAsync({ useFactory, inject })`.
 *
 * The registry of `@blackcube/ssr` holds the handlers decorated with `@RoutingHandler()` that are providers of the
 * application, under those of the configuration. `HandlerDescriptorFactory` of `@blackcube/dcore` reads it.
 */
@Module({
    imports: [
        DiscoveryModule,
    ],
    providers: [
        HandlerExplorer,
        {
            provide: SsrRouteProvider,
            useFactory: (options: ISsrModuleOptions, handlerExplorer: HandlerExplorer): SsrRouteProvider => {
                const routeProvider = new SsrRouteProvider({
                    analyzer: (handlerClass: IHandlerClass, method: string, errorHandler: boolean) => handlerExplorer.analyze(handlerClass, method, errorHandler),
                    configHandlers: options.configHandlers,
                    configErrorHandlers: options.configErrorHandlers,
                });

                handlerExplorer.explore(routeProvider);

                return routeProvider;
            },
            inject: [
                SSR_MODULE_OPTIONS,
                HandlerExplorer,
            ],
        },
        {
            provide: HandlerDescriptorFactory,
            useFactory: (routeProvider: SsrRouteProvider): HandlerDescriptorFactory => new HandlerDescriptorFactory(routeProvider),
            inject: [
                SsrRouteProvider,
            ],
        },
    ],
    exports: [
        HandlerDescriptorFactory,
        SsrRouteProvider,
    ],
})
export class SsrModule extends ConfigurableModuleClass {
}
