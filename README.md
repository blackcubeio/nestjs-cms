# @blackcube/nestjs-cms

The Blackcube CMS in a NestJS application on Express, by one import. The module reads its settings from the
environment of the application, gives dcore its connection and its files, routes a request to the handler of its
page, serves the cache of the derived images, and writes and checks the CSRF token of a visitor.

The pages of the CMS are answered by handlers written as methods of Nest controllers, found by their decorator. The
module also answers the special routes (`robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, the markdown
version of a page) and the redirects, keeps the language of the visitor, and answers a missing route or a thrown
error with the error pages of the CMS.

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

## Options

The options of the pages:

| Option | Default | |
|---|---|---|
| `excludedPrefixes` | `[]` | paths the CMS leaves alone, without their leading slash |
| `xeo` | `false` | builds the SEO data of a page |
| `jsonLdTransformer` | `null` | receives the JSON-LD objects of a page and returns the ones to use |
| `mdAlternate` | `false` | gives the URL of the markdown version of a page, and its `Link` header |
| `specialPaths` | `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, `.md` | keys `robots`, `sitemap`, `llms`, `llms-full`, `md-suffix`; a missing key keeps its default |
| `locale` | `true` | `false` leaves the language of a request to the application |
| `configHandlers`, `configErrorHandlers` | none | handlers named by route in the configuration; for the same route they replace a decorated handler |

## Settings

The other options of `forRoot()` are the settings of the CMS. A setting that is not given is read from the
environment of the application, under the names a PHP Blackcube application reads: the two share one `.env`.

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

## Writing a handler

A handler is a method of a provider, of any module of the application. It is written as a method of a controller:
`@Req()`, `@Res()`, `@Query()`, guards, interceptors, pipes and filters work, and so do the returned value,
`@HttpCode()`, `@Header()` and `@Render()`. `@RoutingHandler()` gives it the route the types of the CMS name.

```typescript
import { Injectable, Render } from '@nestjs/common';
import type { Entities } from '@blackcube/dcore';
import { CmsContentOrTag, RoutingHandler } from '@blackcube/nestjs-cms';

@Injectable()
export class PageHandler {
    @RoutingHandler({ route: 'page' })
    @Render('page')
    show(@CmsContentOrTag() element: Entities.Content | Entities.Tag): { title: string | null } {
        return { title: element.getName() };
    }
}
```

### What a handler is given

A page of the CMS is a published `Content` or a published `Tag`. A parameter decorator says what the handler takes
of it, and in which form. A handler takes as many of them as it needs, in any order.

| Decorator | The parameter is | Take it when |
|---|---|---|
| `@CmsContent()` | `Entities.Content`: the content of the page | the route serves contents only |
| `@CmsTag()` | `Entities.Tag`: the tag of the page | the route serves tags only |
| `@CmsContentOrTag()` | `Entities.Content \| Entities.Tag`: the page itself, whichever it is | the route serves both; `instanceof` tells them apart |
| `@CmsElement()` | `Element` of `@blackcube/dcore`: the reference of the page, not the page | the handler needs the route of the page rather than its data |
| `@CmsSlug()` | `Entities.Slug`: the host and the path of the page, `null` when the page has no slug | the handler needs the URL of the page |
| `@CmsException()` | `Error`: the error an error handler answers, `null` in any other handler | the handler is an error page |

`@CmsContent()`, `@CmsTag()` and `@CmsContentOrTag()` give the same object, the model of the page: its name, its
elastic properties, its blocs (`getBlocsQuery()`), its slug, its language. They differ by what they accept:

- `@CmsContent()` on a page that is a tag, or `@CmsTag()` on a page that is a content, is an error:
  `Handler expects Content but element is Tag`. The request is answered with the status 500.
- `@CmsContentOrTag()` accepts both. It is the one to take unless the handler reads what only a content or only a
  tag has.

`@CmsElement()` gives another object. An `Element` is the reference the CMS names a page by:

| Method | Value |
|---|---|
| `getType()` | `content` or `tag` |
| `getId()` | the id of the page |
| `toRoute()` | `dcore-c-12` for the content 12, `dcore-t-7` for the tag 7: what a `route` field of a bloc or of a menu holds |
| `await getModel()` | the page itself, the object `@CmsContentOrTag()` gives; it is not read again |

The reference is what the URL helpers of dcore work with: the route is their key.

| Call | Value |
|---|---|
| `await Element.getLink(element.toRoute())` | the public URL of the page, `null` when it has none |
| `await Element.getUrlsFromRoutes(routes)` | the public URLs of several pages by their route, read together and kept for the request |
| `await Element.extractUrl(bloc, ['route', 'url'])` | the URL a bloc links to: the page of its `route` field, else its `url` field |

So a handler that compares the page with the links of a menu or of a bloc, or that needs URLs by route, takes
`@CmsElement()`. A handler that takes `@CmsContentOrTag()` and needs the reference builds it:
`Element.createFromModel(element)`.

`@RoutingHandler()` on a class names its method `handle`, or the one `method` gives. One instance of a handler
serves the whole application. A handler that takes `@Res()` without `passthrough` answers itself.

Two handler classes of the same name are refused: a handler is named by the name of its class.

## Types

When the application starts, `TypeRegistrar` writes a `Type` for each route of the handlers no type carries yet. The
administration then lists the type, and gives it its blocs.

| Column | Value |
|---|---|
| `handler` | the route |
| `name` | the route in words: `not-found` gives `not found`, `serverError` gives `server error` |
| `contentAllowed`, `tagAllowed` | what the handler accepts: contents only with `@CmsContent()`, tags only with `@CmsTag()`, both with `@CmsContentOrTag()` or `@CmsElement()`, and both when the handler takes none of them |

- A type that carries the route is left as it is: its name, what it allows and its blocs belong to the
  administration. No type is changed, no type is deleted.
- When another type already has the name, nothing is written and it is logged.

## SEO data

With `xeo`, the routing writes the SEO data of the page on the request (`ISsrRequest`) and in the `locals` of the
response, where a view reads them without being given them: `xeo` and `ogUrl` when the page has a Xeo, `jsonLds`
when there are some. With `mdAlternate`, `mdAlternateUrl` is written the same way, and the answer carries
`Link: <…>; rel="alternate"; type="text/markdown"`.

## Language

The language of a request is `request.locale`; it is absent when no language is set.

- Before the route is resolved: the language of the cookie `locale` when the site handles it, else the one of
  `Accept-Language` when the site handles it, else none.
- When a `Content` or a `Tag` is resolved: its language, when the site handles it. It is written in the cookie
  `locale` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` on https, no lifetime).

The site handles the active `Language` rows. `LocaleManager` is exported: `set(request, response, lang)` sets and
keeps a language, a language switch for instance.

## Error pages

`CmsExceptionFilter` is a filter of the whole application. A route nothing answers and an error thrown while a
request is answered are answered by the error handler of their status, with the first element of the CMS whose
type names the route of that handler — in the language of the request when there is one.

```typescript
@Injectable()
export class ErrorHandler {
    @RoutingHandler({ route: 'error-404', errorCode: 404 })
    @Render('error')
    notFound(@CmsContent() content: Entities.Content, @CmsException() exception: Error): { title: string | null; message: string } {
        return { title: content.getName(), message: exception.message };
    }

    @RoutingHandler({ route: 'error-5xx', errorCodesRange: [500, 599] })
    @Render('error')
    server(@CmsContent() content: Entities.Content): { title: string | null } {
        return { title: content.getName() };
    }
}
```

- A handler says which statuses it answers: one status with `errorCode`, a range with `errorCodesRange`. For a
  status, the handler of that exact code is taken, else the first one whose range holds it.
- The status is the one Nest would answer: the status of an `HttpException`, the `statusCode` of an HTTP error of a
  library, 500 for another error. It is the status of the answer, whatever `@HttpCode()` says.
- Without an error handler for the status, or without an element for it, Nest answers.
- When the error page itself throws, `CMS error handler failed, default error page used instead` is logged and Nest
  answers.
- An error page carries the Xeo of its own element, no JSON-LD and no markdown version. It reads the language, it
  does not set it.

## CSRF

`CsrfService.getMaskedToken(request)` gives the token of the visitor to write in a page: in a hidden field named
`_csrf` of a form, or in a meta a script reads to send it back in the `X-CSRF-Token` header. The token is kept in the
cookie `csrf`, which the scripts do not read; what is written in a page is the token under a random mask, another one
each time.

```typescript
@Injectable()
export class ContactHandler {
    constructor(
        protected readonly csrfService: CsrfService,
    ) {
    }

    @RoutingHandler({ route: 'contact' })
    @Render('contact')
    show(@Req() request: ISsrRequest, @CmsContentOrTag() element: Entities.Content | Entities.Tag): { title: string | null; csrf: string } {
        return {
            title: element.getName(),
            csrf: this.csrfService.getMaskedToken(request),
        };
    }
}
```

Every request but a `GET`, a `HEAD` or an `OPTIONS` is checked: the token of its `_csrf` field, else of its
`X-CSRF-Token` header, must be the one of its cookie. A request that fails is answered the status 422, by the error
page of the CMS for that status when there is one.

## Differences with the PHP packages

- One module mounts the CMS; in PHP each package brings its configuration, merged when the application is built.
- A handler is a method of a provider; the PHP also builds a handler from its class (`construct`, `invoke`).
- The element is given by a parameter decorator; the PHP reads the type of the parameter.
- The handlers are found among the providers when the application starts; the PHP scans files and caches the result.
- A type is written for a route no type carries when the application starts; the PHP writes none, its
  administration lists the routes of the PHP handlers.
- The language is kept in a cookie; the PHP keeps it in its session.
- The CSRF token is kept in a cookie; the PHP keeps it in its session.
- The module mounts the check of the CSRF token; in PHP it is a middleware an application adds to its stack
  (`Yiisoft\Csrf\CsrfTokenMiddleware`).

## Scripts

```bash
npm run build   # dist/: CommonJS, ES module, declarations
npm test        # real HTTP requests on a NestJS application, against what the PHP answered
```

Most cases read and write a database: `DB_URL` (`mysql://login:password@host:port/databaseName`), in a `.env` file
or in the environment. They create and drop tables of their own, named `nodeNestCms_...`. Without `DB_URL` they
are skipped.

The values measured in PHP are in `tests/support/fixtures`.

## License

BSD-3-Clause. See [LICENSE.md](LICENSE.md).

## Author

Philippe Gaultier <philippe@blackcube.io>
