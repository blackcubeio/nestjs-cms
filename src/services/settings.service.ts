/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { join } from 'node:path';
import type { ISsrModuleOptions } from '../interfaces/ssr-module.interfaces';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CMS_MODULE_OPTIONS } from '../cms.module-definition';
import type { ICmsModuleOptions } from '../interfaces/cms-module.interfaces';

/**
 * What the CMS works with: an option of the module when it is given, else the environment of the application under
 * the names of a PHP Blackcube application (`App\AppEnvironment` of blackcube/starter), else a default.
 */
@Injectable()
export class SettingsService {
    constructor(
        @Inject(CMS_MODULE_OPTIONS) protected readonly options: ICmsModuleOptions,
        protected readonly configService: ConfigService,
    ) {
    }

    /**
     * The folder the derived images are written in, served under `getCacheUrl()`.
     */
    getCachePath(): string {
        return this.options.cachePath ?? join(process.cwd(), 'public', 'cache');
    }

    getCacheUrl(): string {
        return this.options.cacheUrl ?? '/cache';
    }

    /**
     * `mysql://login:password@host:port/databaseName`, the login and the password percent-encoded.
     */
    getDatabaseUrl(): string {
        let url = this.options.databaseUrl ?? null;

        if (url === null) {
            const user = encodeURIComponent(this.configService.getOrThrow<string>('DB_USER'));
            const password = encodeURIComponent(this.configService.get<string>('DB_PASSWORD', ''));
            const host = this.configService.get<string>('DB_HOST', '127.0.0.1');
            const port = this.configService.get<string>('DB_PORT', '3306');
            const database = this.configService.getOrThrow<string>('DB_DATABASE');

            url = `mysql://${user}:${password}@${host}:${port}/${database}`;
        }

        return url;
    }

    /**
     * The folder the files of the contents are stored in (`@blfs`).
     */
    getFilesystemPath(): string {
        return this.options.filesystemPath ?? this.configService.getOrThrow<string>('FILESYSTEM_LOCAL_PATH');
    }

    /**
     * The options of `SsrModule`: the ones of the module, the paths of the cache of the derived images added to the
     * ones the CMS leaves alone.
     */
    getSsrOptions(): ISsrModuleOptions {
        const cachePrefix = `${this.getCacheUrl().replace(/^\/+|\/+$/g, '')}/`;
        const excludedPrefixes = this.options.excludedPrefixes ?? [];

        return {
            ...this.options,
            excludedPrefixes: excludedPrefixes.includes(cachePrefix) === true ? excludedPrefixes : [...excludedPrefixes, cachePrefix],
        };
    }

    getTablePrefix(): string {
        return this.options.tablePrefix ?? this.configService.get<string>('DB_TABLE_PREFIX', '');
    }

    /**
     * The folder an upload lands in (`@bltmp`).
     */
    getTemporaryPath(): string {
        return this.options.temporaryPath ?? join(process.cwd(), 'runtime', 'tmp');
    }

    /**
     * The time zone the publication dates of the contents are compared in: `APP_TIMEZONE`. `undefined` without it or
     * when it is empty: the one of the database server is kept.
     */
    getTimezone(): string | undefined {
        const timezone = this.options.timezone ?? this.configService.get<string>('APP_TIMEZONE');

        return timezone === '' ? undefined : timezone;
    }

    /**
     * Whether the application runs in debug (`APP_DEBUG`).
     */
    isDebug(): boolean {
        return this.isEnabled('APP_DEBUG');
    }

    /**
     * Whether a flag of the environment is on: `true`, `1` or `yes`, in any case. A flag the environment does not
     * name is off.
     */
    isEnabled(key: string): boolean {
        return ['true', '1', 'yes'].includes(this.configService.get<string>(key, 'false').toLowerCase()) === true;
    }
}
