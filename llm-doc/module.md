# nestjs-cms — Modules

## Three modules

| Module | Role | Mounted by |
|---|---|---|
| `CmsModule` | the whole CMS: settings, dcore, files, cookies, CSRF, proxy, cache of the derived images, and `SsrModule` | the application |
| `SsrModule` | the pages: registry, routing middleware, error filter, special handlers, types | `CmsModule`, or the application alone |
| `SettingsModule` | `SettingsService` and the `ConfigModule` of `@nestjs/config` | `CmsModule` |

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

`CmsModule.forRoot(options = {})` and `CmsModule.forRootAsync({ imports, useFactory, inject })` (`src/cms.module.ts:98-104`). `SsrModule` is given its options by `SettingsService.getSsrOptions()` (`:109-129`).

## Options of the pages (`ISsrModuleOptions`, `src/interfaces/ssr-module.interfaces.ts`)

| Option | Default | Effect |
|---|---|---|
| `excludedPrefixes: string[]` | `[]` | paths the CMS leaves alone, without their leading slash |
| `xeo: boolean` | `false` | builds the SEO data of a page |
| `jsonLdTransformer` | `null` | `(jsonLds) => jsonLds`: the JSON-LD objects to use |
| `mdAlternate: boolean` | `false` | the URL of the markdown version of a page and its `Link` header |
| `specialPaths` | `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, `.md` | keys `robots`, `sitemap`, `llms`, `llms-full`, `md-suffix`; a missing key keeps its default |
| `defaultLocale: string` | none | the language of a request that asks for none the site handles; not checked against the `Language` rows |
| `locale: boolean` | `true` | `false`: the routing neither reads nor sets the language, `defaultLocale` included |
| `configHandlers`, `configErrorHandlers` | none | handlers by route; for the same route they replace a decorated handler |

`xeo` and `mdAlternate` are on for `=== true` only, `locale` is off for `=== false` only (`src/ssr-routing.middleware.ts:53-58`).

## Settings (`ICmsModuleOptions extends ISsrModuleOptions`, `src/services/settings.service.ts`)

| Option | Without it | Getter |
|---|---|---|
| `databaseUrl` | `mysql://<DB_USER>:<DB_PASSWORD>@<DB_HOST>:<DB_PORT>/<DB_DATABASE>`, login and password percent-encoded; `DB_PASSWORD` defaults to empty, `DB_HOST` to `127.0.0.1`, `DB_PORT` to `3306` | `getDatabaseUrl()` (`:40-54`) |
| `tablePrefix` | `DB_TABLE_PREFIX`, else `''` | `getTablePrefix()` (`:77-79`) |
| `timezone` | `APP_TIMEZONE`; absent or empty, nothing is set: the zone of the server is kept. The zone of the MySQL session, so of `NOW()`, which the publication dates are compared with | `getTimezone()` (`:92-96`) |
| `filesystemPath` | `FILESYSTEM_LOCAL_PATH` | `getFilesystemPath()` (`:59-61`) |
| `temporaryPath` | `<cwd>/runtime/tmp` | `getTemporaryPath()` (`:84-86`) |
| `cachePath` | `<cwd>/public/cache` | `getCachePath()` (`:29-31`) |
| `cacheUrl` | `/cache` | `getCacheUrl()` (`:33-35`) |

- `DB_USER`, `DB_DATABASE` and `FILESYSTEM_LOCAL_PATH` are read with `ConfigService.getOrThrow()`: without them, and without the option that stands for them, the application does not start.
- `getSsrOptions()` returns the options with `<cacheUrl without its slashes>/` added to `excludedPrefixes` (`:67-75`). Measured on the build, 2026-12-09: `{ cacheUrl: '/media/', excludedPrefixes: ['assets/'], xeo: true }` → `excludedPrefixes: ['assets/', 'media/']`; no option → `excludedPrefixes: ['cache/']`.
- `isEnabled(key)`: `true` when the variable is `true`, `1` or `yes`, in any case; a variable the environment does not name is off. `isDebug()` is `isEnabled('APP_DEBUG')` (`:101-111`).

The environment is read by `ConfigModule.forRoot()` of `@nestjs/config` (`.env` of the folder the application is started from). `SettingsModule` exports `ConfigModule` and `SettingsService` (`src/settings.module.ts`): an application that imports `CmsModule` injects `ConfigService` and `SettingsService`.

## Providers

| Provider | Built with | Exported by |
|---|---|---|
| `Connection` (`@blackcube/query`) | `{ url: getDatabaseUrl(), tablePrefix: getTablePrefix(), timezone: getTimezone() }` | `CmsModule` |
| `FileProvider` (`@blackcube/fileprovider`) | two local filesystems, `@blfs` (`getFilesystemPath()`, the default alias) and `@bltmp` (`getTemporaryPath()`) | `CmsModule` |
| `CacheFile` | `{ fileProvider, cachePath, cacheUrl }` | `CmsModule` |
| `CsrfService` | | `CmsModule` |
| `SettingsService`, `ConfigModule` | | `SettingsModule` |
| `SsrRouteProvider` (`@blackcube/ssr`) | the analyzer of `HandlerExplorer`, `configHandlers`, `configErrorHandlers`, then the decorated handlers | `SsrModule` |
| `HandlerDescriptorFactory`, `JsonLdBuilder` (`@blackcube/dcore`) | | `SsrModule` |
| `Locale` (`@blackcube/ssr`), `LocaleManager`, `HandlerDispatcher` | | `SsrModule` |
| `SpecialText`, `HandlerExplorer`, `TypeRegistrar`, `SsrRoutingMiddleware`, the six special handlers, `DcoreService`, `CsrfMiddleware` | | not exported |

`CmsModule` exports `SettingsModule` and `SsrModule` (`src/cms.module.ts:124-127`): what they export is injectable in the application. Sources: `src/cms.module.ts:36-90`, `src/ssr.module.ts:46-121`.

## What is mounted, and when

| When | What | Source |
|---|---|---|
| module init | `QueryExpressions.register(connection)`, `Dcore.configure({ connection, fileProvider, cacheFile })`, then the schema of the tables of `Content`, `Tag`, `Bloc` and `GlobalXeo` is read | `DcoreService.onModuleInit()`, `src/services/dcore.service.ts` |
| registry built | the providers of the application are read once: each handler decorated with `@RoutingHandler()` is added to the registry | `src/ssr.module.ts:88-104` |
| middleware, in this order | `trust proxy` set to `true`; `cachePath` served under `cacheUrl` (no index); `cookie-parser`, then `CsrfMiddleware`, on `/`; then `SsrRoutingMiddleware` on `/` | `src/cms.module.ts:131-137`, `src/ssr.module.ts:123-125` |
| whole application | `CmsExceptionFilter` as `APP_FILTER` | `src/ssr.module.ts:62-65` |
| application bootstrap | a `Type` is written for each route no type carries | `TypeRegistrar.onApplicationBootstrap()` |
| application shutdown | `Dcore.clear()`, then the connection is closed | `DcoreService.onApplicationShutdown()` |

The middleware of `CmsModule` runs before the one of `SsrModule`: Nest mounts the middleware of a module before the one of the modules it imports. The connection is closed on shutdown only when the application enables the shutdown hooks of Nest (`app.enableShutdownHooks()`), or is closed with `app.close()`.

The body of a request is read by the parsers of Nest: an application changes them in its `main.ts`.

## `SsrModule` alone

```typescript
SsrModule.forRoot({ xeo: true, mdAlternate: true })
```

For an application that gives dcore its connection itself: `Dcore.configure()` in an `onModuleInit` at the latest. `SsrModule` mounts the pages — registry, routing, error pages, special routes, language, types — and neither the settings, nor the cookies, nor the CSRF token, nor the static cache, nor `trust proxy`. Without a configured dcore at bootstrap, no type is written and `Dcore is not configured: no type was written for the routes of the handlers` is logged (`src/services/type-registrar.ts:44-52`).
