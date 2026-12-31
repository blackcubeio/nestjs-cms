/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import type { ICmsModuleOptions } from '../src/interfaces/cms-module.interfaces';
import { SettingsService } from '../src/services/settings.service';

/**
 * The settings of the CMS on a given environment: the `ConfigService` of `@nestjs/config`, on the values of the
 * case.
 */
function createSettings(options: ICmsModuleOptions, environment: Record<string, string>): SettingsService {
    return new SettingsService(options, new ConfigService(environment));
}

describe('SettingsService', () => {
    it('builds the URL of the database from the environment, the login and the password percent-encoded', () => {
        const settings = createSettings({}, {
            DB_USER: 'site@prod',
            DB_PASSWORD: 'p@ss/w:rd #1',
            DB_HOST: 'db.example.org',
            DB_PORT: '3307',
            DB_DATABASE: 'blackcube',
        });

        expect(settings.getDatabaseUrl()).toBe('mysql://site%40prod:p%40ss%2Fw%3Ard%20%231@db.example.org:3307/blackcube');
    });

    it('reads the local host, the port 3306, no password and no table prefix when the environment names none', () => {
        const settings = createSettings({}, { DB_USER: 'site', DB_DATABASE: 'blackcube' });

        expect(settings.getDatabaseUrl()).toBe('mysql://site:@127.0.0.1:3306/blackcube');
        expect(settings.getTablePrefix()).toBe('');
    });

    it('refuses an environment without the login or the name of the database, or without the folder of the files', () => {
        expect(() => createSettings({}, { DB_DATABASE: 'blackcube' }).getDatabaseUrl()).toThrow('DB_USER');
        expect(() => createSettings({}, { DB_USER: 'site' }).getDatabaseUrl()).toThrow('DB_DATABASE');
        expect(() => createSettings({}, {}).getFilesystemPath()).toThrow('FILESYSTEM_LOCAL_PATH');
    });

    it('reads the environment under the names of a PHP Blackcube application', () => {
        const settings = createSettings({}, { DB_TABLE_PREFIX: 'bc_', FILESYSTEM_LOCAL_PATH: '/srv/files' });

        expect(settings.getTablePrefix()).toBe('bc_');
        expect(settings.getFilesystemPath()).toBe('/srv/files');
    });

    it('takes an option before the environment', () => {
        const settings = createSettings({
            databaseUrl: 'mysql://given:given@given:1/given',
            tablePrefix: 'given_',
            filesystemPath: '/given/files',
        }, {
            DB_USER: 'site',
            DB_DATABASE: 'blackcube',
            DB_TABLE_PREFIX: 'bc_',
            FILESYSTEM_LOCAL_PATH: '/srv/files',
        });

        expect(settings.getDatabaseUrl()).toBe('mysql://given:given@given:1/given');
        expect(settings.getTablePrefix()).toBe('given_');
        expect(settings.getFilesystemPath()).toBe('/given/files');
    });

    it('compares the publication dates in the time zone of the environment, in the one of the server without it', () => {
        expect(createSettings({}, { APP_TIMEZONE: 'Europe/Paris' }).getTimezone()).toBe('Europe/Paris');
        expect(createSettings({ timezone: 'Asia/Tokyo' }, { APP_TIMEZONE: 'Europe/Paris' }).getTimezone()).toBe('Asia/Tokyo');
        expect(createSettings({}, {}).getTimezone()).toBeUndefined();
        expect(createSettings({}, { APP_TIMEZONE: '' }).getTimezone()).toBeUndefined();
    });

    it('works under the folder the application is started from when it is given no folder', () => {
        const settings = createSettings({}, {});

        expect(settings.getTemporaryPath()).toBe(join(process.cwd(), 'runtime', 'tmp'));
        expect(settings.getCachePath()).toBe(join(process.cwd(), 'public', 'cache'));
        expect(settings.getCacheUrl()).toBe('/cache');
    });

    it('reads a flag of the environment: on for true, 1 and yes in any case, off for anything else and without it', () => {
        const settings = createSettings({}, { APP_DEBUG: 'True', ONE: '1', YES: 'YES', OFF: 'false', ZERO: '0', OTHER: 'on' });

        expect(settings.isDebug()).toBe(true);
        expect(['ONE', 'YES', 'OFF', 'ZERO', 'OTHER', 'ABSENT'].map((key) => settings.isEnabled(key))).toEqual([true, true, false, false, false, false]);
        expect(createSettings({}, {}).isDebug()).toBe(false);
    });

    it('gives SsrModule its options, the paths of the cache added once to the ones the CMS leaves alone', () => {
        expect(createSettings({ xeo: true }, {}).getSsrOptions()).toMatchObject({ xeo: true, excludedPrefixes: ['cache/'] });
        expect(createSettings({ excludedPrefixes: ['assets/'] }, {}).getSsrOptions().excludedPrefixes).toEqual(['assets/', 'cache/']);
        expect(createSettings({ excludedPrefixes: ['cache/', 'assets/'] }, {}).getSsrOptions().excludedPrefixes).toEqual(['cache/', 'assets/']);
        expect(createSettings({ cacheUrl: '/derived/images/' }, {}).getSsrOptions().excludedPrefixes).toEqual(['derived/images/']);
    });
});
