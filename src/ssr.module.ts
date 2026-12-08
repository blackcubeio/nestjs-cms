/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import {
    ElasticMdService,
    HandlerDescriptorFactory,
    JsonLdBuilder,
    LlmsService,
    MdService,
    RobotsService,
    SitemapService,
} from '@blackcube/dcore';
import { type IHandlerClass, Locale, SpecialText, SsrRouteProvider } from '@blackcube/ssr';
import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { APP_FILTER, DiscoveryModule } from '@nestjs/core';
import { CmsExceptionFilter } from './filters/cms-exception.filter';
import { LlmFullHandler } from './handlers/llm-full.handler';
import { LlmHandler } from './handlers/llm.handler';
import { MdHandler } from './handlers/md.handler';
import { RedirectHandler } from './handlers/redirect.handler';
import { RobotsHandler } from './handlers/robots.handler';
import { SitemapHandler } from './handlers/sitemap.handler';
import type { ISsrModuleOptions } from './interfaces/ssr-module.interfaces';
import { HandlerDispatcher } from './services/handler-dispatcher';
import { HandlerExplorer } from './services/handler-explorer';
import { LocaleManager } from './services/locale-manager';
import { TypeRegistrar } from './services/type-registrar';
import { SsrRoutingMiddleware } from './ssr-routing.middleware';
import { ConfigurableModuleClass, SSR_MODULE_OPTIONS } from './ssr.module-definition';

/**
 * `@blackcube/ssr` in a NestJS application (`config/web/di.php` of the PHP package):
 * `SsrModule.forRoot({ ... })`, or `SsrModule.forRootAsync({ useFactory, inject })`.
 *
 * The registry of `@blackcube/ssr` holds the handlers decorated with `@RoutingHandler()` that are providers of the
 * application, under those of the configuration. `HandlerDescriptorFactory` of `@blackcube/dcore` reads it.
 * `TypeRegistrar` writes a `Type` for each of its routes no type carries, when the application starts.
 *
 * The routing middleware is mounted on the root of the application: it sees every request, with its URL whole.
 * `CmsExceptionFilter` is a filter of the whole application: the error pages of the CMS answer a route nothing
 * answers and an error thrown anywhere, when the registry holds an error handler for their status.
 */
@Module({
    imports: [
        DiscoveryModule,
    ],
    providers: [
        HandlerDispatcher,
        HandlerExplorer,
        LlmFullHandler,
        LlmHandler,
        LocaleManager,
        MdHandler,
        RedirectHandler,
        RobotsHandler,
        SitemapHandler,
        SsrRoutingMiddleware,
        TypeRegistrar,
        {
            provide: APP_FILTER,
            useClass: CmsExceptionFilter,
        },
        {
            provide: JsonLdBuilder,
            useFactory: (): JsonLdBuilder => new JsonLdBuilder(),
        },
        {
            provide: Locale,
            useFactory: (): Locale => new Locale(),
        },
        {
            provide: SpecialText,
            useFactory: (): SpecialText => {
                const elasticMdService = new ElasticMdService();

                return new SpecialText(
                    new RobotsService(),
                    new SitemapService(),
                    new LlmsService(elasticMdService),
                    new MdService(elasticMdService),
                );
            },
        },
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
        HandlerDispatcher,
        JsonLdBuilder,
        Locale,
        LocaleManager,
        SsrRouteProvider,
    ],
})
export class SsrModule extends ConfigurableModuleClass implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
        consumer.apply(SsrRoutingMiddleware).forRoutes('/');
    }
}
