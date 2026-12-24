# nestjs-cms — Integration

## Split

| Package | Role |
|---|---|
| `@blackcube/query`, `@blackcube/active-record` | connection, queries, models |
| `@blackcube/fileprovider` | the files of the contents, the cache of the derived images |
| `@blackcube/dcore` | the models of the CMS, links, Xeo, text services |
| `@blackcube/ssr` | registry, resolution of a request, SEO tags, special texts — no HTTP |
| `@blackcube/nestjs-cms` | the NestJS binding: modules, decorators, middleware, filter, CSRF |
| the application | its handlers, its views, its own controllers |

## Installation

```bash
npm install @blackcube/nestjs-cms @nestjs/common @nestjs/core @nestjs/platform-express @nestjs/config reflect-metadata
```

## What the application provides

| What | How |
|---|---|
| the import | `CmsModule.forRoot({ ... })` in its root module |
| the settings | options of `forRoot()`, or the environment: `DB_USER`, `DB_DATABASE`, `FILESYSTEM_LOCAL_PATH` required; `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_TABLE_PREFIX`, `APP_TIMEZONE` optional (`.env` read by `@nestjs/config`) |
| a database | the tables of a Blackcube CMS, written by the migrations of the PHP packages: this package writes rows of `types` only |
| the handlers | providers with `@RoutingHandler()`, one route for each type of page, and the error handlers |
| the views | a view engine set on the Express application (`app.setViewEngine()`, `app.setBaseViewsDir()`) when a handler uses `@Render()`; the head written from `xeo`, `ogUrl`, `jsonLds`, `mdAlternateUrl` of the `locals` |
| a Nest application on Express | `NestFactory.create<NestExpressApplication>(AppModule)`; the body parsers it needs (`app.useBodyParser('urlencoded', { extended: true })` for a form) |

```typescript
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
    const app = await NestFactory.create<NestExpressApplication>(AppModule);

    app.enableShutdownHooks();
    await app.listen(3000);
}

void bootstrap();
```

`enableShutdownHooks()` makes a signal call `onApplicationShutdown()`: the connection is closed (`src/services/dcore.service.ts`). `app.close()` calls it as well.

## Sharing an installation with PHP

The environment names are the ones a PHP Blackcube application reads (`App\AppEnvironment` of the starter): both applications run on one `.env`, one database and one folder of files. The administration is the PHP one. The language and the CSRF token are kept in cookies here and in the session in PHP: they are not shared.

## Build

`npm run build` → `dist/`: CommonJS (`dist/index.cjs`), ES module (`dist/index.es.js`), declarations (`dist/types`). The archive holds `dist`, `docs`, `llm-doc` and `CHANGELOG.md` (`package.json`, `files`).

## Tests

`npm test` (jest, `node --env-file-if-exists=.env`): 9 spec files, 60 `it()` declarations in the sources — `cms-module`, `ssr-routing`, `error-pages`, `locale`, `type-registrar`, `handler-explorer`, `routing-handler`, `settings`, `accept-language`.

- Real HTTP requests on a NestJS application, compared with what PHP answered. No mock.
- The suites `CmsModule`, `SsrRoutingMiddleware`, `CmsExceptionFilter`, `LocaleManager` and `TypeRegistrar` need a database (`dbDescribe`, `tests/support/dcore-tables.ts:43-48`): `DB_URL` (`mysql://login:password@host:port/databaseName`), in `.env` (see `.env.example`) or in the environment. Without it they are skipped.
- They create and drop tables of their own, prefixed `nodeNestCms_`.
- `tests/support/cms-application.ts` is a whole application on `CmsModule`, `tests/support/site-handlers.ts` and `tests/support/error-handlers.ts` are handlers: examples to read.

## Fixtures (`tests/support/fixtures`)

| File | Content |
|---|---|
| `php-ssr.json` | what PHP answered: `requestUrls`, `injection`, `process`, `languages`, `acceptLanguage`, `quill`, `files` |
| `php-handlers.json` | the registry of PHP for the same handlers: `routes`, `handlers`, `errorHandlers`, `statuses`, `logged` |
| `php-accept-language.json` | `Accept-Language` headers and what the ICU of PHP reads of them |
| `php-tables.json` | the tables the migrations of PHP write |

## Differences of form with PHP

| | PHP | Here |
|---|---|---|
| Mounting | each package brings its configuration, merged when the application is built | one module |
| A handler | a class (`construct`, `invoke`) or a method | a method of a provider |
| What a handler is given | read from the type of the parameter | a parameter decorator |
| Finding the handlers | a scan of the source files, cached | the providers Nest holds, read at start |
| Types | none written: the administration lists the routes of the PHP handlers | a type written at start for each route no type carries |
| Language | kept in the session | kept in the cookie `locale` |
| CSRF token | kept in the session | kept in the cookie `csrf` |
| CSRF check | a middleware the application adds to its stack | mounted by the module |
| Special routes, redirect | handlers that answer a PSR-7 response | handlers that write the Express response |
| Error pages | a fallback handler and a throwable response factory | one exception filter of the whole application |

## Not ported

- The handler modes `construct` and `invoke`.
- The administration (dboard) and the migrations: they stay in PHP.
- A session.
- Another HTTP platform than Express.
