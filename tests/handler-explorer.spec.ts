/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import { HandlerDescriptorFactory, type IErrorHandlerInfo, type IHandlerInfo } from '@blackcube/dcore';
import { type IErrorHandlerEntry, SsrRouteProvider } from '@blackcube/ssr';
import { type INestApplicationContext, Injectable, Module, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CmsContent, CmsException } from '../src/decorators/cms.decorators';
import { RoutingHandler } from '../src/decorators/routing-handler.decorator';
import type { ISsrModuleOptions } from '../src/interfaces/ssr-module.interfaces';
import { HandlerExplorer } from '../src/services/handler-explorer';
import { SsrModule } from '../src/ssr.module';
import { SSR_MODULE_OPTIONS } from '../src/ssr.module-definition';
import { BlogHandler, ConfigHandler, ErrorsHandler, ForbiddenHandler, PageHandler } from './support/handlers';
import { RecordingLogger } from './support/recording-logger';

/**
 * What the PHP registry gave for the handlers of `tests/support/handlers.ts` written in PHP, found by the scan of
 * their attributes, with the same configuration (`php-handlers.json`).
 */
interface IMeasuredHandlers {
    php: string;
    routes: string[];
    handlers: Record<string, IHandlerInfo | null>;
    errorHandlers: Record<string, IErrorHandlerEntry | null>;
    statuses: Record<string, IErrorHandlerInfo | null>;
    logged: string[];
}

/**
 * The configuration of the measure: two routes replace a decorated handler, two exist by the configuration only.
 */
const MEASURED_OPTIONS: ISsrModuleOptions = {
    configHandlers: {
        'replaced': [ConfigHandler, 'show'],
        'config-only': [ConfigHandler, 'error'],
    },
    configErrorHandlers: {
        'error-replaced': { handler: [ConfigHandler, 'error'], min: 410, max: 411 },
        'error-config-only': { handler: [ConfigHandler, 'show'], code: 451 },
    },
};

@Module({
    providers: [
        BlogHandler,
        ConfigHandler,
        ErrorsHandler,
        ForbiddenHandler,
        PageHandler,
    ],
})
class HandlersModule {
}

/**
 * The name of a PHP class without its namespace: the registry names a handler and what it expects that way here.
 */
function shortName(name: string): string {
    return name.slice(name.lastIndexOf('\\') + 1);
}

/**
 * A handler of the measure as the port names it. The PHP calls a handler found on its class by `__invoke()`, mode
 * `invoke`: the port has one mode, `method`, and such a handler answers by `handle()`.
 */
function describeMeasured<T extends IHandlerInfo>(info: T | null): T | null {
    return info === null
        ? null
        : { ...info, class: shortName(info.class), mode: 'method', method: info.method ?? 'handle', expects: info.expects.map(shortName) };
}

/**
 * The handlers decorated with `@RoutingHandler()` found in a real Nest application, against the PHP registry.
 */
describe('HandlerExplorer', () => {
    let measured: IMeasuredHandlers;
    let application: INestApplicationContext | null = null;

    async function createApplication(imports: Array<Type<unknown> | ReturnType<typeof SsrModule.forRoot>>, logger = new RecordingLogger()): Promise<INestApplicationContext> {
        @Module({ imports })
        class TestApplicationModule {
        }

        application = await NestFactory.createApplicationContext(TestApplicationModule, { logger, abortOnError: false });

        return application;
    }

    beforeAll(async () => {
        const fixturePath = join(dirname(fileURLToPath(import.meta.url)), 'support', 'fixtures', 'php-handlers.json');

        measured = JSON.parse((await readFile(fixturePath)).toString()) as IMeasuredHandlers;
    });

    afterEach(async () => {
        await application?.close();
        application = null;
    });

    it('finds the handlers of a class, of a method, by status code and by range, as the PHP scan does', async () => {
        const logger = new RecordingLogger();
        const routeProvider = (await createApplication([SsrModule.forRoot(MEASURED_OPTIONS), HandlersModule], logger)).get(SsrRouteProvider);
        const routes = [...routeProvider.getAvailableRoutes()].sort();
        const handlers: Record<string, IHandlerInfo | null> = {};
        const errorHandlers: Record<string, IHandlerInfo | null> = {};
        const statuses: Record<string, IErrorHandlerInfo | null> = {};

        for (const route of routes) {
            handlers[route] = routeProvider.getHandlerInfo(route);
            errorHandlers[route] = routeProvider.getErrorHandlerInfoByRoute(route);
        }

        for (const status of Object.keys(measured.statuses)) {
            statuses[status] = routeProvider.getErrorHandlerInfo(Number(status));
        }

        expect(routes).toEqual(measured.routes);
        expect(handlers).toEqual(Object.fromEntries(measured.routes.map((route) => [route, describeMeasured(measured.handlers[route])])));
        expect(errorHandlers).toEqual(Object.fromEntries(measured.routes.map((route) => [route, describeMeasured(measured.errorHandlers[route])])));
        expect(statuses).toEqual(Object.fromEntries(Object.entries(measured.statuses).map(([status, info]) => [status, describeMeasured(info)])));
        expect([...logger.errors].sort()).toEqual(measured.logged);
        expect(measured.logged.length).toBe(5);
    });

    it('replaces a decorated handler by the entry of the configuration for the same route', async () => {
        const routeProvider = (await createApplication([SsrModule.forRoot(MEASURED_OPTIONS), HandlersModule])).get(SsrRouteProvider);

        expect(routeProvider.getHandlerInfo('replaced')).toEqual({ class: 'ConfigHandler', mode: 'method', method: 'show', expects: ['Slug'] });
        expect(routeProvider.getErrorHandlerInfoByRoute('error-replaced'))
            .toEqual({ class: 'ConfigHandler', mode: 'method', method: 'error', expects: ['Throwable', 'Tag'], code: null, min: 410, max: 411 });
        expect(routeProvider.getErrorHandlerInfo(410)?.route).toBe('error-teapot');
    });

    it('leaves a normal route when the range is invalid, and logs it', async () => {
        const logger = new RecordingLogger();
        const routeProvider = (await createApplication([SsrModule.forRoot({}), HandlersModule], logger)).get(SsrRouteProvider);

        for (const route of ['reversed-range', 'short-range', 'long-range', 'empty-range']) {
            expect(routeProvider.getHandlerInfo(route)?.class).toBe('BlogHandler');
            expect(routeProvider.getErrorHandlerInfoByRoute(route)).toBeNull();
        }

        expect(routeProvider.getHandlerInfo('reversed-range')?.expects).toEqual(['Content']);
        expect(routeProvider.getErrorHandlerInfoByRoute('error-code-bad-range')).toMatchObject({ code: 429, min: null, max: null });
        expect(logger.errors).toContain('RoutingHandler: invalid errorCodesRange for route "reversed-range" — expected [min, max] with min <= max, got [599,500]');
    });

    it('finds the handlers of every module, wherever the module is imported', async () => {
        @Injectable()
        class EarlyHandler {
            @RoutingHandler({ route: 'early' })
            show(): string {
                return 'early';
            }
        }

        @Injectable()
        class NestedHandler {
            @RoutingHandler({ route: 'nested' })
            show(): string {
                return 'nested';
            }
        }

        @Module({ providers: [NestedHandler] })
        class NestedModule {
        }

        @Module({ imports: [NestedModule], providers: [EarlyHandler] })
        class EarlyModule {
        }

        const routeProvider = (await createApplication([EarlyModule, SsrModule.forRoot({}), HandlersModule])).get(SsrRouteProvider);

        expect([...routeProvider.getAvailableRoutes()].sort()).toEqual(expect.arrayContaining(['article', 'early', 'nested', 'page']));
        expect(routeProvider.getHandlerInfo('nested')).toEqual({ class: 'NestedHandler', mode: 'method', method: 'show', expects: [] });
    });

    it('calls the method a decorated class names, handle when it names none', async () => {
        @RoutingHandler({ route: 'named', method: 'show' })
        @Injectable()
        class NamedHandler {
            show(@CmsContent() content: unknown): unknown {
                return content;
            }
        }

        @Module({ providers: [NamedHandler] })
        class NamedModule {
        }

        const routeProvider = (await createApplication([SsrModule.forRoot({}), NamedModule, HandlersModule])).get(SsrRouteProvider);

        expect(routeProvider.getHandlerInfo('named')).toEqual({ class: 'NamedHandler', mode: 'method', method: 'show', expects: ['Content'] });
        expect(routeProvider.getHandlerInfo('page')).toEqual({ class: 'PageHandler', mode: 'method', method: 'handle', expects: ['Content|Tag'] });
    });

    it('refuses to start with a decorated class that has no method to call', async () => {
        @RoutingHandler({ route: 'broken' })
        @Injectable()
        class BrokenHandler {
            show(): string {
                return 'broken';
            }
        }

        @Module({ providers: [BrokenHandler] })
        class BrokenModule {
        }

        await expect(createApplication([SsrModule.forRoot({}), BrokenModule])).rejects.toThrow('Method BrokenHandler::handle() does not exist');
    });

    it('refuses a handler of the configuration that has no such method when the registry is read', async () => {
        const routeProvider = (await createApplication([SsrModule.forRoot({ configHandlers: { missing: [ConfigHandler, 'missing'] } }), HandlersModule]))
            .get(SsrRouteProvider);

        expect(() => routeProvider.getHandlerInfo('missing')).toThrow('Method ConfigHandler::missing() does not exist');
    });

    it('reads @CmsException() for an error handler only', async () => {
        const handlerExplorer = (await createApplication([SsrModule.forRoot({}), HandlersModule])).get(HandlerExplorer);

        class Handler {
            show(@CmsException() exception: unknown, @CmsContent() content: unknown): unknown[] {
                return [exception, content];
            }
        }

        expect(handlerExplorer.analyze(Handler, 'show', false)).toEqual({ class: 'Handler', mode: 'method', method: 'show', expects: ['Content'] });
        expect(handlerExplorer.analyze(Handler, 'show', true)).toEqual({ class: 'Handler', mode: 'method', method: 'show', expects: ['Throwable', 'Content'] });
    });

    it('gives dcore its handler descriptor factory on the registry, and the options to the module', async () => {
        const created = await createApplication([SsrModule.forRoot(MEASURED_OPTIONS), HandlersModule]);

        expect(created.get(HandlerDescriptorFactory)).toBeInstanceOf(HandlerDescriptorFactory);
        expect(created.get(SsrRouteProvider)).toBeInstanceOf(SsrRouteProvider);
        expect(created.get<ISsrModuleOptions>(SSR_MODULE_OPTIONS, { strict: false })).toBe(MEASURED_OPTIONS);
    });

    it('takes its options from a factory', async () => {
        @Injectable()
        class Settings {
            readonly excludedPrefixes = ['admin/'];
        }

        @Module({ providers: [Settings], exports: [Settings] })
        class SettingsModule {
        }

        const created = await createApplication([
            SsrModule.forRootAsync({
                imports: [SettingsModule],
                useFactory: (settings: Settings): ISsrModuleOptions => ({ ...MEASURED_OPTIONS, excludedPrefixes: settings.excludedPrefixes }),
                inject: [Settings],
            }),
            HandlersModule,
        ]);

        expect(created.get<ISsrModuleOptions>(SSR_MODULE_OPTIONS, { strict: false }).excludedPrefixes).toEqual(['admin/']);
        expect(created.get(SsrRouteProvider).getHandlerInfo('config-only')).toEqual({ class: 'ConfigHandler', mode: 'method', method: 'error', expects: ['Tag'] });
    });
});
