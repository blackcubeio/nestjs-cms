# @blackcube/nestjs-cms

The Blackcube CMS in a NestJS application on Express, by one import. The module reads its settings from the
environment of the application, gives dcore its connection and its files, mounts the routing of the pages
(`@blackcube/nestjs-ssr`), serves the cache of the derived images, and writes and checks the CSRF token of a visitor.

An application then holds its own code only: its handlers, its widgets, its views.

## Installation

```bash
npm install @blackcube/nestjs-cms
```

`@nestjs/common`, `@nestjs/config`, `@nestjs/core`, `@nestjs/platform-express` and `reflect-metadata` are peer
dependencies.

## Module

```typescript
import { CmsModule } from '@blackcube/nestjs-cms';
import { Module } from '@nestjs/common';
import { PageHandler } from './handlers/page.handler';

@Module({
    imports: [
        CmsModule.forRoot({
            excludedPrefixes: ['assets/'],
            xeo: true,
            mdAlternate: true,
        }),
    ],
    providers: [
        PageHandler,
    ],
})
export class AppModule {
}
```

`CmsModule.forRootAsync({ useFactory, inject })` builds the options from other providers.

The package exports everything `@blackcube/nestjs-ssr` exports: `RoutingHandler`, the `@Cms*()` parameter
decorators, `ISsrRequest`, `LocaleManager`... An application imports them from `@blackcube/nestjs-cms`. How a
handler is written is in the README of `@blackcube/nestjs-ssr`.

## Settings

The options of `forRoot()` are the ones of `SsrModule` (`excludedPrefixes`, `xeo`, `mdAlternate`, `specialPaths`,
`locale`, `configHandlers`...) and the settings of the CMS. A setting that is not given is read from the environment
of the application, under the names a PHP Blackcube application reads: the two share one `.env`.

| Option | Without it | What it is |
|---|---|---|
| `databaseUrl` | `DB_USER`, `DB_PASSWORD`, `DB_HOST` (`127.0.0.1`), `DB_PORT` (`3306`), `DB_DATABASE` | `mysql://login:password@host:port/databaseName` |
| `tablePrefix` | `DB_TABLE_PREFIX`, else none | the prefix of the tables |
| `filesystemPath` | `FILESYSTEM_LOCAL_PATH` | the folder the files of the contents are stored in (`@blfs`) |
| `temporaryPath` | `runtime/tmp` | the folder an upload lands in (`@bltmp`) |
| `cachePath` | `public/cache` | the folder the derived images are written in |
| `cacheUrl` | `/cache` | the URL that folder is served under |

The default folders are under the folder the application is started from. Without `DB_USER`, `DB_DATABASE` or
`FILESYSTEM_LOCAL_PATH`, and without the option that stands for them, the application does not start.

The environment is read by `@nestjs/config` (`.env`). The module exports its `ConfigModule`: an application that
imports `CmsModule` injects `ConfigService` to read its own settings.

`SettingsService` gives the settings above to the application (`getCacheUrl()`, `getFilesystemPath()`...), and two
readings of the environment: `isDebug()` (`APP_DEBUG`), and `isEnabled(key)` for a flag of the application — on for
`true`, `1` and `yes`.

## What the module does

| | |
|---|---|
| dcore | It is given the connection, the two filesystems and the cache of the derived images when the application starts. The connection is closed when the application stops. |
| Pages | `SsrModule` is mounted with the options of the module: routing, special routes, redirects, language, error pages, a type written for each route no type carries. |
| Cache of the derived images | `cachePath` is served under `cacheUrl`, and the CMS leaves the paths under `cacheUrl` alone. |
| Cookies | The cookies of a request are read (`request.cookies`). |
| Proxy | The application trusts its proxy: the scheme and the host of a request are the ones the visitor asked. |
| CSRF | See below. |

The module exports `Connection`, `FileProvider`, `CacheFile`, `CsrfService`, `SettingsService`, and what `SsrModule`
exports (`JsonLdBuilder`, `LocaleManager`, `HandlerDispatcher`...).

The middleware of the module runs before the routing of the pages. The body of a request is read by the parsers of
Nest: an application that changes them does it in its `main.ts`, as any NestJS application.

## CSRF

`CsrfService.getMaskedToken(request)` gives the token of the visitor to write in a page: in a hidden field named
`_csrf` of a form, or in a meta a script reads to send it back in the `X-CSRF-Token` header. The token is kept in the
cookie `csrf`, which the scripts do not read; what is written in a page is the token under a random mask, another one
each time.

```typescript
@RoutingHandler({ route: 'page' })
show(@Req() request: ISsrRequest, @CmsContentOrTag() element: Entities.Content | Entities.Tag): IGivenPage {
    return {
        name: element.getName() as string,
        method: request.method,
        protocol: request.protocol,
        token: this.csrfService.getMaskedToken(request),
        readsEnvironment: this.configService.get<string>('DB_URL') !== undefined,
    };
}
```

Every request but a `GET`, a `HEAD` or an `OPTIONS` is checked: the token of its `_csrf` field, else of its
`X-CSRF-Token` header, must be the one of its cookie. A request that fails is answered the status 422, by the error
page of the CMS for that status when there is one.

## Differences with the PHP packages

- One module mounts the CMS; in PHP each package brings its configuration, merged when the application is built.
- The CSRF token is kept in a cookie; the PHP keeps it in its session.
- The module mounts the check of the CSRF token; in PHP it is a middleware an application adds to its stack
  (`Yiisoft\Csrf\CsrfTokenMiddleware`).

## Scripts

```bash
npm run build   # dist/: CommonJS, ES module, declarations
npm test        # real HTTP requests on a NestJS application that imports the module alone
```

The cases of the module read and write a database: `DB_URL` (`mysql://login:password@host:port/databaseName`), in a
`.env` file or in the environment. They create and drop tables of their own, named `nodeNestCms_...`. Without
`DB_URL` they are skipped.

## License

BSD-3-Clause. See [LICENSE.md](LICENSE.md).

## Author

Philippe Gaultier <philippe@blackcube.io>
