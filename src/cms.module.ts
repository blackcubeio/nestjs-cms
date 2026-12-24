/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { CacheFile, FileProvider, FilesystemType } from '@blackcube/fileprovider';
import { Connection } from '@blackcube/query';
import { type DynamicModule, type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { ExpressAdapter } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { CMS_MODULE_ASYNC_OPTIONS_TYPE } from './cms.module-definition';
import type { ICmsModuleOptions } from './interfaces/cms-module.interfaces';
import type { ISsrModuleOptions } from './interfaces/ssr-module.interfaces';
import { CsrfMiddleware } from './middlewares/csrf.middleware';
import { CsrfService } from './services/csrf.service';
import { DcoreService } from './services/dcore.service';
import { SettingsService } from './services/settings.service';
import { SettingsModule } from './settings.module';
import { SsrModule } from './ssr.module';

/**
 * The Blackcube CMS in a NestJS application, by one import: `CmsModule.forRoot({ ... })`, or
 * `CmsModule.forRootAsync({ useFactory, inject })`. Its options are the ones of `SsrModule` and the settings of the
 * CMS, each of them read from the environment of the application when it is not given (`ICmsModuleOptions`).
 *
 * The module gives dcore its connection, the files of the contents and the cache of the derived images, mounts the
 * routing of the pages (`SsrModule`), serves the cache of the derived images, reads the cookies of a request,
 * writes and checks the CSRF token of a visitor, and trusts the proxy the application is behind: the scheme and the
 * host of a request are the ones the visitor asked.
 *
 * Its middleware runs before the routing of the pages: Nest mounts the middleware of a module before the one of the
 * modules it imports.
 */
@Module({
    providers: [
        CsrfMiddleware,
        CsrfService,
        DcoreService,
        {
            provide: Connection,
            useFactory: (settingsService: SettingsService): Connection => new Connection({
                url: settingsService.getDatabaseUrl(),
                tablePrefix: settingsService.getTablePrefix(),
                timezone: settingsService.getTimezone(),
            }),
            inject: [
                SettingsService,
            ],
        },
        {
            provide: FileProvider,
            useFactory: (settingsService: SettingsService): FileProvider => new FileProvider({
                filesystems: {
                    '@blfs': {
                        type: FilesystemType.LOCAL,
                        path: settingsService.getFilesystemPath(),
                    },
                    '@bltmp': {
                        type: FilesystemType.LOCAL,
                        path: settingsService.getTemporaryPath(),
                    },
                },
                defaultAlias: '@blfs',
            }),
            inject: [
                SettingsService,
            ],
        },
        {
            provide: CacheFile,
            useFactory: (settingsService: SettingsService, fileProvider: FileProvider): CacheFile => new CacheFile({
                fileProvider,
                cachePath: settingsService.getCachePath(),
                cacheUrl: settingsService.getCacheUrl(),
            }),
            inject: [
                SettingsService,
                FileProvider,
            ],
        },
    ],
    exports: [
        CacheFile,
        Connection,
        CsrfService,
        FileProvider,
    ],
})
export class CmsModule implements NestModule {
    constructor(
        protected readonly httpAdapterHost: HttpAdapterHost<ExpressAdapter>,
        protected readonly settingsService: SettingsService,
    ) {
    }

    static forRoot(options: ICmsModuleOptions = {}): DynamicModule {
        return this.compose(SettingsModule.forRoot(options));
    }

    static forRootAsync(options: typeof CMS_MODULE_ASYNC_OPTIONS_TYPE): DynamicModule {
        return this.compose(SettingsModule.forRootAsync(options));
    }

    /**
     * The module on its settings: `SsrModule` is given its options by them.
     */
    protected static compose(settingsModule: DynamicModule): DynamicModule {
        return {
            module: this,
            imports: [
                settingsModule,
                SsrModule.forRootAsync({
                    imports: [
                        settingsModule,
                    ],
                    useFactory: (settingsService: SettingsService): ISsrModuleOptions => settingsService.getSsrOptions(),
                    inject: [
                        SettingsService,
                    ],
                }),
            ],
            exports: [
                SettingsModule,
                SsrModule,
            ],
        };
    }

    configure(consumer: MiddlewareConsumer): void {
        const httpAdapter = this.httpAdapterHost.httpAdapter;

        httpAdapter.set('trust proxy', true);
        httpAdapter.useStaticAssets(this.settingsService.getCachePath(), { prefix: this.settingsService.getCacheUrl(), index: false });
        consumer.apply(cookieParser(), CsrfMiddleware).forRoutes('/');
    }
}
