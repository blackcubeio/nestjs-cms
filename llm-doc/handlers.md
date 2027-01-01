# nestjs-cms — Handlers

## A handler

```typescript
import type { Entities } from '@blackcube/dcore';
import { CmsContentOrTag, RoutingHandler } from '@blackcube/nestjs-cms';
import { Injectable, Render } from '@nestjs/common';

@Injectable()
export class PageHandler {
    @RoutingHandler({ route: 'page' })
    @Render('page')
    show(@CmsContentOrTag() element: Entities.Content | Entities.Tag): { title: string | null } {
        return { title: element.getName() };
    }
}
```

The provider is listed in the `providers` of a module of the application. One instance serves the whole application: it is asked to Nest with `moduleRef.get(handlerClass, { strict: false })` (`src/services/handler-dispatcher.ts:90`).

## `@RoutingHandler(options)` (`src/decorators/routing-handler.decorator.ts`)

On a method, or on a class. Metadata key `blackcube:ssr:routing-handler`.

| Option | Meaning |
|---|---|
| `route: string` | the route: the `handler` column of the types it serves |
| `method?: string` | on a class only: the method called; `handle` without it |
| `errorCode?: number \| null` | the status an error handler answers |
| `errorCodesRange?: number[] \| null` | `[min, max]`: the statuses an error handler answers |

A handler with `errorCode`, or with a valid `errorCodesRange`, is an error handler; any other is the handler of a route (`src/services/handler-explorer.ts:148-163`).

Measured on the build, 2026-12-09 (`HandlerExplorer.exploreClass()`):

| Declaration | Registered as |
|---|---|
| method `show` with `{ route: 'page' }` | route `page`, method `show`, `errorCodes: null` |
| class with `{ route: 'whole' }` | route `whole`, method `handle` |
| class with `{ route: 'named', method: 'run' }` | route `named`, method `run` |
| `{ route: 'error-404', errorCode: 404 }` | `errorCodes: { code: 404, min: null, max: null }` |
| `{ route: 'error-5xx', errorCodesRange: [500, 599] }` | `errorCodes: { code: null, min: 500, max: 599 }` |
| `{ route: 'bad', errorCodesRange: [599, 500] }` | `errorCodes: null` — a normal route; logged: `RoutingHandler: invalid errorCodesRange for route "bad" — expected [min, max] with min <= max, got [599,500]` |

A class is read first, then its methods (`:112-140`). For the same route, a handler of `configHandlers` / `configErrorHandlers` replaces a decorated one (ssr, `routing.md`).

## The `@Cms*()` parameters (`src/decorators/cms.decorators.ts`)

| Decorator | `CmsParameterType` | The parameter is |
|---|---|---|
| `@CmsContent()` | `CONTENT` = `'Content'` | `Entities.Content`; on a page that is a tag the request fails: `Handler expects Content but element is Tag` |
| `@CmsTag()` | `TAG` = `'Tag'` | `Entities.Tag`; on a page that is a content: `Handler expects Tag but element is Content` |
| `@CmsContentOrTag()` | `CONTENT_OR_TAG` = `'Content\|Tag'` | `Entities.Content \| Entities.Tag`, the same object as above without the refusal |
| `@CmsElement()` | `ELEMENT` = `'Element'` | `Element` of dcore: `getType()`, `getId()`, `toRoute()`, `await getModel()` |
| `@CmsSlug()` | `SLUG` = `'Slug'` | `Entities.Slug`, `null` when the page has no slug |
| `@CmsException()` | `EXCEPTION` = `'Throwable'` | the `Error` an error handler answers; `null` in any other handler |

- The refusal is thrown by dcore when the data of the handler are built (`dcore/src/services/handler-descriptor-factory.ts:96`, `:104`): the request is answered with the status 500, by the error page of the CMS when there is one.
- A decorator does two things: it declares what the method expects (metadata `blackcube:ssr:cms-parameters`, on the class, by method name, `:78-93`), and it gives the value when the handler is called — the first value of that type among `request.handlerData` (`:58-68`).
- Any number of them, in any order, mixed with `@Req()`, `@Res()`, `@Query()`, `@Body()`...
- On a parameter of a constructor: `A CMS parameter (Content) is a parameter of a handler method, not of a constructor`.

Measured on the build, 2026-12-09, a method with `@CmsContentOrTag()` (index 0), `@CmsSlug()` (1), `@CmsException()` (2):

| Call | Result |
|---|---|
| `handlerExplorer.analyze(PageHandler, 'show', false)` | `{ class: 'PageHandler', mode: 'method', method: 'show', expects: ['Content\|Tag', 'Slug'] }` |
| `handlerExplorer.analyze(PageHandler, 'show', true)` | `expects: ['Content\|Tag', 'Slug', 'Throwable']` |
| `handlerExplorer.analyze(PageHandler, 'zz', false)` | throws `Method PageHandler::zz() does not exist` |

`expects` is in the order of the parameters; `Throwable` is kept for an error handler only (`src/services/handler-explorer.ts:46-64`).

## How a handler is found (`HandlerExplorer`, `src/services/handler-explorer.ts`)

| Method | Behaviour |
|---|---|
| `explore(routeProvider)` | every provider Nest holds whose token is a class; each decorated handler → `routeProvider.add(route, handlerClass, method, errorCodes)` (`:70-84`) |
| `analyze(handlerClass, method, errorHandler): IHandlerInfo` | the analyzer of the registry of ssr; registers the class |
| `register(handlerClass)` | keeps a class under its name; another class of the same name throws `Two handler classes are named PageHandler: a handler is named by the name of its class` (`:99-107`) |
| `getHandlerClass(name)` | the class, `null` when no handler of that name is known |

The providers are read once, when the registry is built. No file is scanned, nothing is cached on disk.

## How a handler is called and answered (`HandlerDispatcher`, `src/services/handler-dispatcher.ts`)

`await call(descriptor, data, request, response, next, statusCode = null): IHandlerAnswer | null` (`:69-115`) calls the handler without writing its answer:

1. The mode of the descriptor must be `method`: otherwise `Unknown handler mode: <mode>`. Its class must be a known handler: otherwise `Unknown handler class: <name>`.
2. The method is the one of the descriptor, `HandlerDispatcher.DEFAULT_METHOD` = `'handle'` without one.
3. `request.handlerData = data`; with `statusCode`, `response.status(statusCode)`.
4. The method is called by Nest (`ExternalContextCreator`, guards, interceptors and filters on, context type `http`): guards, interceptors, pipes and exception filters of the handler run, and the route parameters of Nest are given. The call is built once for a class and a method (`:145-173`).
5. It returns what is left to write, `null` when the handler takes `@Res()` or `@Next()` without `passthrough`, or when the headers are already sent (`:102-112`, `:179-186`). What is left to write is an `IHandlerAnswer` (`src/interfaces/handler-dispatcher.interfaces.ts:28-33`): `callback` (the method), `result` (what it returned), `givenStatusCode` (the `statusCode` of the call) and `statusCode`, the status the answer is written with: the given one, else the one of `@HttpCode()`, else the one of the response.

`await write(answer, response)` (`:138-140`) writes it. `await dispatch(descriptor, data, request, response, next, statusCode = null)` (`:120-133`) is `call()` then `write()`: the error pages and the markdown version of a page use it. The routing calls the two apart, to look at the status in between (`request.md`).

Writing the answer (`reply()`, `:192-216`):

| Declared on the method | Effect |
|---|---|
| `@Header(name, value)` | each header is set |
| `@Render(view)` | the view is rendered with the returned value; the status is the given one, else the one of `@HttpCode()` when there is one |
| no `@Render()` | the returned value is the body (`httpAdapter.reply`), with the given status, else the one of `@HttpCode()` |

The given status is the one of an error page: it replaces `@HttpCode()`.

## The handlers of the module (`src/handlers`)

| Handler | Key of the special route | Answers |
|---|---|---|
| `RobotsHandler` | `robots` | `SpecialText.generateRobots(uri)` |
| `SitemapHandler` | `sitemap` | `SpecialText.generateSitemap(uri)` |
| `LlmHandler` | `llms` | `SpecialText.generateLlms(uri, request.locale ?? null)` |
| `LlmFullHandler` | `llms-full` | `SpecialText.generateLlmsFull(uri, request.locale ?? null)` |
| `MdHandler` | `md` | `SpecialText.generateMd(uri, handlerData.path)` |
| `RedirectHandler` | `redirect` | the status `handlerData.httpCode`, `Location: handlerData.redirectUrl`, no body (`redirect.handler.ts:17-23`) |

The five text handlers extend `AbstractTextHandler`: 200 with the text, its `Content-Type` and its `Vary` when it has one; 404 without a body when there is no document (`abstract-text.handler.ts:27-42`). They are providers of `SsrModule`, registered by the routing middleware (`src/ssr-routing.middleware.ts:60-62`), and are not routes of the registry: no type is written for them.

## Types written at start (`TypeRegistrar`, `src/services/type-registrar.ts`)

At application bootstrap, for each route of the registry (`getAvailableRoutes()`), when no `Type` has `handler` = the route (`:58-71`):

| Column | Value |
|---|---|
| `handler` | the route |
| `name` | `buildName(route)`: the route in words, lower case |
| `contentAllowed` | `true` unless the handler expects tags only |
| `tagAllowed` | `true` unless the handler expects contents only |

- `Content\|Tag` or `Element` in `expects` allows both; no `@Cms*()` page parameter allows both (`:80-91`).
- A type that carries the route is left as it is. No type is changed, no type is deleted.
- When another type already has the name: nothing is written, `Route "<route>": no type was written, a type named "<name>" carries another handler` is logged as a warning.
- The write is one transaction. When it fails and the route is carried meanwhile (two applications starting together), the failure is ignored; otherwise it is logged and thrown (`:93-110`).

`buildName()` measured on the build, 2026-12-09:

| Route | Name |
|---|---|
| `not-found` | `not found` |
| `serverError` | `server error` |
| `error-404` | `error 404` |
| `blog.post` | `blog post` |
| `page_list` | `page list` |
| `HTMLPage` | `html page` |
