# @blackcube/nestjs-cms — LLM index

## Role

`@blackcube/nestjs-cms` is the binding of the Blackcube CMS for a NestJS application on Express. One import, `CmsModule.forRoot()`, reads the settings of the CMS, gives dcore its connection and its files, routes a request to the handler of its page, answers the special routes and the redirects, keeps the language of the visitor, answers an error with the error pages of the CMS, serves the cache of the derived images, and writes and checks the CSRF token.

An application holds its handlers, its views and its own code only. A handler is a method of a provider, written as a method of a Nest controller.

## Package card

| | |
|---|---|
| Package | `@blackcube/nestjs-cms` (`package.json`) |
| Entry | `dist/index.cjs` (CommonJS), `dist/index.es.js` (ES module), `dist/types/index.d.ts` |
| Runtime exports | 32 — modules `CmsModule`, `SsrModule`, `SettingsModule`; tokens `CMS_MODULE_OPTIONS`, `SSR_MODULE_OPTIONS`; decorators `RoutingHandler`, `CmsContent`, `CmsTag`, `CmsContentOrTag`, `CmsElement`, `CmsSlug`, `CmsException`; enum `CmsParameterType`; services `SettingsService`, `DcoreService`, `CsrfService`, `LocaleManager`, `HandlerExplorer`, `HandlerDispatcher`, `TypeRegistrar`; middlewares `SsrRoutingMiddleware`, `CsrfMiddleware`; filter `CmsExceptionFilter`; handlers `AbstractTextHandler`, `RobotsHandler`, `SitemapHandler`, `LlmHandler`, `LlmFullHandler`, `MdHandler`, `RedirectHandler`; helpers `RequestUri`, `AcceptLanguage` (`src/index.ts:7-49`) |
| Types | `ICmsModuleOptions`, `ISsrModuleOptions`, `ISsrRequest`, `IRoutingHandlerOptions`, `ICmsParameter`, `IExploredHandler`, `IHandlerAnswer`, `IHandlerCall`, `IResponseHeader` |
| Dependencies | `@blackcube/fileprovider`, `@blackcube/query`, `@blackcube/php-compat` (^1.0), `@blackcube/dcore`, `@blackcube/ssr` (^1.1), `cookie-parser` (^1.4.7) |
| Peer dependencies | `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` (^12.1.3), `@nestjs/config` (^12.0.0), `reflect-metadata` (^0.2.2) |
| HTTP platform | Express only (`ExpressAdapter`, `cookie-parser`, `response.locals`) |
| Database | the one of `@blackcube/query`: MySQL |

## Rules

1. One import mounts everything: `CmsModule.forRoot({ ... })` or `CmsModule.forRootAsync({ useFactory, inject })`. Nothing else is registered by hand — no middleware, no filter, no `Dcore.configure()`.
2. A handler is a method of a provider decorated with `@RoutingHandler({ route })`. The provider is listed in the `providers` of any module; it is not a controller and has no `@Get()`.
3. A handler takes the page through a parameter decorator: `@CmsContent()`, `@CmsTag()`, `@CmsContentOrTag()`, `@CmsElement()`, `@CmsSlug()`, `@CmsException()`. The type of a parameter says nothing at runtime.
4. A route is the `handler` column of a `Type`: an element is served by the handler whose route its type names.
5. Two handler classes never share a name: a handler is named by the name of its class.
6. An error handler is a handler with `errorCode` or `errorCodesRange`.
7. The language of a request is `request.locale`; the SEO data are on the request and in `response.locals`. Type the request `ISsrRequest`.
8. A setting that is not given as an option is read from the environment under the names of a PHP Blackcube application (`DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_TABLE_PREFIX`, `APP_TIMEZONE`, `FILESYSTEM_LOCAL_PATH`).
9. Every request but `GET`, `HEAD` and `OPTIONS` carries the CSRF token: field `_csrf` or header `X-CSRF-Token`.
10. Everything that reads the database is a promise: `await`.
11. The page of a Content or of a Tag answers its markdown version on its own path for `Accept: text/markdown`, unless its handler answers a redirection or answers itself with `@Res()` (`request.md`).

## Parts

| File | Content | Read when |
|---|---|---|
| [module.md](module.md) | `CmsModule`, `SsrModule`, `SettingsModule`; options, settings, providers, what is mounted and when | importing the CMS, configuring it |
| [handlers.md](handlers.md) | `@RoutingHandler()`, the `@Cms*()` parameters, how a handler is found, called and answered, the types written at start | writing a handler |
| [request.md](request.md) | one request step by step: routing, special routes, SEO data, language, error pages, CSRF | reading the request in a handler or a view, an error page, a form |
| [integration.md](integration.md) | installation, what the application provides, build, tests, fixtures, differences with PHP | installing, testing |
| [extension.md](extension.md) | extension points, protected members, what is not extensible | going beyond the options |
