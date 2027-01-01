# nestjs-cms — Extension

## Extension points

| Need | Point |
|---|---|
| a page type | a provider with `@RoutingHandler({ route })`; the type is written at start |
| an error page | `@RoutingHandler({ route, errorCode })` or `errorCodesRange`, and an element of that type in the administration |
| a handler chosen by the configuration | `configHandlers: { page: [PageHandler, 'show'] }`, `configErrorHandlers: { 'error-404': { handler: [ErrorHandler, 'notFound'], code: 404 } }` — for the same route they replace a decorated handler; the class is still a provider |
| paths the CMS leaves alone | `excludedPrefixes` |
| other paths for the special routes | `specialPaths` |
| the JSON-LD of a page changed | `jsonLdTransformer` |
| the language chosen by the application | `locale: false`, then `request.locale` set by the application; or `LocaleManager.set(request, response, lang)` for a language switch |
| options built from other providers | `CmsModule.forRootAsync({ imports, useFactory, inject })` |
| dcore configured by the application (another connection, other filesystems, a cache) | `SsrModule.forRoot()` alone, and `Dcore.configure()` in an `onModuleInit` |
| guards, interceptors, pipes, filters on a handler | the decorators of Nest on the method or on the class: the handler is called through Nest |
| another value read from the request in a handler | a parameter decorator of Nest (`createParamDecorator`) |
| the application's own routes | ordinary controllers: a request no handler of the CMS answers goes on to them |
| a flag or a setting of the application | `SettingsService.isEnabled(key)`, `ConfigService` |

## A parameter decorator of the application

The `@Cms*()` decorators are built on `createParamDecorator` of Nest (`src/decorators/cms.decorators.ts:78-93`); one of the application works the same way and reads what the routing wrote on the request:

```typescript
import type { ISsrRequest } from '@blackcube/nestjs-cms';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

export const PageXeo = createParamDecorator(
    (_data: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<ISsrRequest>().xeo ?? null,
);
```

It declares nothing to the registry: only the `@Cms*()` decorators say what a handler expects, and so what its type allows.

## A language switch

`LocaleManager` is exported: a controller of the application injects it and calls `await this.localeManager.set(request, response, lang)` with the Express request and response. The language is set on the request and written in the cookie `locale`; a language the site does not handle is ignored (`src/services/locale-manager.ts:69-79`). The next page of the CMS that is resolved sets the language to its own again (`src/ssr-routing.middleware.ts:200-202`).

## Protected members

No class is final. The providers of `CmsModule` and of `SsrModule` are listed in their `@Module()` (`src/cms.module.ts:36-90`, `src/ssr.module.ts:46-121`): no option replaces one of them by a subclass.

| Class | Overridable |
|---|---|
| `SsrRoutingMiddleware` | `process`, `prepareDispatch`, `getHandlerMap`, `formatMdAlternateLink`, and the protected members of `AbstractSsrRouting`; public `prepareErrorDispatch`, `resetDispatch` |
| `CmsExceptionFilter` | `answer`, `answerErrorPage`, `extractStatusCode` |
| `HandlerDispatcher` | `createHandlerCall`, `isResponseHandled`, `reply`; public `call`, `dispatch`, `write` |
| `HandlerExplorer` | `exploreClass`, `extractErrorCodes` |
| `TypeRegistrar` | `create`; public `buildName`, `register` |
| `CsrfService` | `getKeptToken`, `getSentToken`, `getToken`, `unmask` |
| `AbstractTextHandler` | `generate(uri, request)`: the document of a text handler |
| `CmsModule` | `static compose(settingsModule)` |

## Internal

- `request.handlerData` and `request.errorPageException` are written by the module for its own use: read them, do not write them.
- The metadata keys `blackcube:ssr:routing-handler` and `blackcube:ssr:cms-parameters`.
- The memory key `cms.csrf.token` of the scope of dcore.
- `HandlerDispatcher` imports internals of Nest (`@nestjs/core/helpers/context-utils.js`, `@nestjs/core/router/route-params-factory.js`, `@nestjs/common/constants.js`): it follows the version of Nest of the peer dependencies.

## Not extensible

- The HTTP platform: Express.
- Handler modes: `method` only.
- The handlers of the special routes and their class names are fixed in `getHandlerMap()` (`src/ssr-routing.middleware.ts:119-128`).
- The names of the cookies (`locale`, `csrf`), of the CSRF field (`_csrf`) and header (`X-CSRF-Token`), and the safe methods are static constants: no option.
- The cookies have no lifetime: they last the session of the browser.
- The filesystems are local ones, `@blfs` and `@bltmp`; another storage is `SsrModule` alone with the application's own `Dcore.configure()`.
- `trust proxy` is `true`: no option.
- A type written at start is never updated nor deleted by the module.
- A handler class name is unique in the application.
