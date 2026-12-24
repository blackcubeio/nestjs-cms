# Installation

## npm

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

## Options

The options of the pages:

| Option | Default | |
|---|---|---|
| `excludedPrefixes` | `[]` | paths the CMS leaves alone, without their leading slash |
| `xeo` | `false` | builds the SEO data of a page |
| `jsonLdTransformer` | `null` | receives the JSON-LD objects of a page and returns the ones to use |
| `mdAlternate` | `false` | gives the URL of the markdown version of a page, and its `Link` header |
| `specialPaths` | `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, `.md` | keys `robots`, `sitemap`, `llms`, `llms-full`, `md-suffix`; a missing key keeps its default |
| `defaultLocale` | none | the language of a request that asks for none the site handles |
| `locale` | `true` | `false` leaves the language of a request to the application |
| `configHandlers`, `configErrorHandlers` | none | handlers named by route in the configuration; for the same route they replace a decorated handler |

## Settings

The other options of `forRoot()` are the settings of the CMS. A setting that is not given is read from the
environment of the application, under the names a PHP Blackcube application reads: the two share one `.env`.

| Option | Without it | What it is |
|---|---|---|
| `databaseUrl` | `DB_USER`, `DB_PASSWORD`, `DB_HOST` (`127.0.0.1`), `DB_PORT` (`3306`), `DB_DATABASE` | `mysql://login:password@host:port/databaseName` |
| `tablePrefix` | `DB_TABLE_PREFIX`, else none | the prefix of the tables |
| `timezone` | `APP_TIMEZONE`, else the one of the database server | the time zone the publication dates of the contents are compared in: a name the database server knows (`Europe/Paris`), or an offset (`+01:00`) |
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
| Pages | Routing, special routes, redirects, language, error pages, a type written for each route no type carries. |
| Cache of the derived images | `cachePath` is served under `cacheUrl`, and the CMS leaves the paths under `cacheUrl` alone. |
| Cookies | The cookies of a request are read (`request.cookies`). |
| Proxy | The application trusts its proxy: the scheme and the host of a request are the ones the visitor asked. |
| CSRF | See below. |

The module exports `Connection`, `FileProvider`, `CacheFile`, `CsrfService`, `SettingsService`, `JsonLdBuilder`,
`LocaleManager`, `HandlerDispatcher`...

The cookies and the CSRF token are handled before the routing of the pages. A request no handler answers goes on to
the rest of the application: its controllers answer it as usual. The whole request runs in a scope of dcore
(`Dcore.scope()`). The body of a request is read by the parsers of Nest: an application that changes them does it
in its `main.ts`, as any NestJS application.

`SsrModule` is the part of the module that answers the pages. An application that gives dcore its connection itself
(`Dcore.configure()`, in an `onModuleInit` at the latest) imports it alone: `SsrModule.forRoot({ ... })` takes the
options of the pages, and mounts neither the settings, nor the cookies, nor the CSRF token.

## Scripts and tests

```bash
npm run build   # dist/: CommonJS, ES module, declarations
npm test        # real HTTP requests on a NestJS application, against what the PHP answered
```

Most cases read and write a database: `DB_URL` (`mysql://login:password@host:port/databaseName`), in a `.env` file
or in the environment. They create and drop tables of their own, named `nodeNestCms_...`. Without `DB_URL` they
are skipped.

The values measured in PHP are in `tests/support/fixtures`.
