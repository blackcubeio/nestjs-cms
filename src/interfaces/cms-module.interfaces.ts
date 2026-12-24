/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { ISsrModuleOptions } from './ssr-module.interfaces';

/**
 * The configuration of the module: the one of `SsrModule` — the routing of the pages — and what the CMS works with.
 *
 * Each of these is read from the environment of the application when it is not given:
 *
 * - `databaseUrl`, `mysql://login:password@host:port/databaseName`: built from `DB_USER`, `DB_PASSWORD`, `DB_HOST`
 *   (`127.0.0.1`), `DB_PORT` (`3306`) and `DB_DATABASE`.
 * - `tablePrefix`: `DB_TABLE_PREFIX`, none without it.
 * - `timezone`, the one the publication dates of the contents are compared in, an offset or a name the database server
 *   knows (`Europe/Paris`): `APP_TIMEZONE`, the one of that server without it.
 * - `filesystemPath`, the folder the files of the contents are stored in (`@blfs`): `FILESYSTEM_LOCAL_PATH`.
 *
 * The others have a default, under the folder the application is started from:
 *
 * - `temporaryPath`, the folder an upload lands in (`@bltmp`): `runtime/tmp`.
 * - `cachePath`, the folder the derived images are written in: `public/cache`.
 * - `cacheUrl`, the URL that folder is served under: `/cache`. The CMS leaves its paths alone.
 */
export interface ICmsModuleOptions extends ISsrModuleOptions {
    cachePath?: string;
    cacheUrl?: string;
    databaseUrl?: string;
    filesystemPath?: string;
    tablePrefix?: string;
    temporaryPath?: string;
    timezone?: string;
}
