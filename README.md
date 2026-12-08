# @blackcube/nestjs-ssr

`@blackcube/ssr` in a NestJS application on Express: the pages of the CMS are answered by handlers written as
methods of Nest controllers, found by their decorator. The module routes a request to the handler of its element,
answers the special routes (`robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, the markdown version of a
page) and the redirects, keeps the language of the visitor, and answers a missing route or a thrown error with the
error pages of the CMS.

## Installation

```bash
npm install @blackcube/nestjs-ssr @blackcube/ssr @blackcube/dcore @blackcube/active-record @blackcube/query
```

`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` and `reflect-metadata` are peer dependencies.

## Module

```typescript
import { Module } from '@nestjs/common';
import { SsrModule } from '@blackcube/nestjs-ssr';

@Module({
    imports: [
        SsrModule.forRoot({
            excludedPrefixes: ['api/', 'admin/'],
            xeo: true,
            mdAlternate: true,
        }),
    ],
    providers: [
        PageHandler,
        ErrorHandler,
    ],
})
export class SiteModule {
}
```

`SsrModule.forRootAsync({ useFactory, inject })` takes the same options from a factory. The module does not set the
connection of the models: it is the one `@blackcube/active-record` is given (`ConnectionProvider.set()`).

| Option | Default | |
|---|---|---|
| `excludedPrefixes` | `[]` | paths the CMS leaves alone, without their leading slash |
| `xeo` | `false` | builds the SEO data of a page |
| `jsonLdTransformer` | `null` | receives the JSON-LD objects of a page and returns the ones to use |
| `mdAlternate` | `false` | gives the URL of the markdown version of a page, and its `Link` header |
| `specialPaths` | `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, `.md` | keys `robots`, `sitemap`, `llms`, `llms-full`, `md-suffix`; a missing key keeps its default |
| `locale` | `true` | `false` leaves the language of a request to the application |
| `configHandlers`, `configErrorHandlers` | none | handlers named by route in the configuration; for the same route they replace a decorated handler |

The routing middleware is mounted on the root of the application. A request no handler answers goes on to the rest
of the application: its controllers answer it as usual. The whole request runs in a scope of dcore
(`Dcore.scope()`).

Behind a proxy, set `trust proxy` on the application: the scheme and the host of a request are the ones Express
reads.

## Writing a handler

A handler is a method of a provider, of any module of the application. It is written as a method of a controller:
`@Req()`, `@Res()`, `@Query()`, guards, interceptors, pipes and filters work, and so do the returned value,
`@HttpCode()`, `@Header()` and `@Render()`. `@RoutingHandler()` gives it the route the types of the CMS name.

```typescript
import { Injectable, Render } from '@nestjs/common';
import type { Entities } from '@blackcube/dcore';
import { CmsContentOrTag, RoutingHandler } from '@blackcube/nestjs-ssr';

@Injectable()
export class PageHandler {
    @RoutingHandler({ route: 'page' })
    @Render('page')
    show(@CmsContentOrTag() element: Entities.Content | Entities.Tag): { title: string } {
        return { title: element.getName() };
    }
}
```

The element of the CMS is given by a parameter decorator:

| Decorator | Value |
|---|---|
| `@CmsContent()` | the resolved `Content`; the handler is refused a `Tag` |
| `@CmsTag()` | the resolved `Tag`; the handler is refused a `Content` |
| `@CmsContentOrTag()` | the resolved element |
| `@CmsElement()` | the `Element` of the resolved element |
| `@CmsSlug()` | its `Slug` |
| `@CmsException()` | the error an error handler answers |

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
| `contentAllowed`, `tagAllowed` | what the handler asks for: `@CmsContent()` allows the contents, `@CmsTag()` the tags, `@CmsContentOrTag()` and `@CmsElement()` both; a handler that asks for none of them allows both |

- A type that carries the route is left as it is: its name, what it allows and its blocs belong to the
  administration. No type is changed, no type is deleted.
- When another type already has the name, nothing is written and it is logged.
- dcore is configured (`Dcore.configure()`) in an `onModuleInit` at the latest. Without it nothing is written, and
  it is logged.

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

The site handles the active `Language` rows. The cookie is read from `request.cookies` when a middleware filled
it, from the `Cookie` header otherwise. `LocaleManager` is exported: `set(request, response, lang)` sets and keeps a
language, a language switch for instance.

## Error pages

`CmsExceptionFilter` is a filter of the whole application. A route nothing answers and an error thrown while a
request is answered are answered by the error handler of their status, with the first element of the CMS whose
type names the route of that handler — in the language of the request when there is one.

```typescript
@Injectable()
export class ErrorHandler {
    @RoutingHandler({ route: 'error-404', errorCode: 404 })
    @Render('error')
    notFound(@CmsContent() content: Entities.Content, @CmsException() exception: Error): { title: string; message: string } {
        return { title: content.getName(), message: exception.message };
    }

    @RoutingHandler({ route: 'error-5xx', errorCodesRange: [500, 599] })
    @Render('error')
    server(@CmsContent() content: Entities.Content): { title: string } {
        return { title: content.getName() };
    }
}
```

- The status is the one Nest would answer: the status of an `HttpException`, 500 for another error. It is the status
  of the answer, whatever `@HttpCode()` says.
- Without an error handler for the status, or without an element for it, Nest answers.
- When the error page itself throws, `CMS error handler failed, default error page used instead` is logged and Nest
  answers.
- An error page carries the Xeo of its own element, no JSON-LD and no markdown version. It reads the language, it
  does not set it.

## Differences with the PHP package

- A handler is a method of a provider; the PHP also builds a handler from its class (`construct`, `invoke`).
- The element is given by a parameter decorator; the PHP reads the type of the parameter.
- The language is kept in a cookie; the PHP keeps it in its session.
- The handlers are found among the providers when the application starts; the PHP scans files and caches the result.
- A type is written for a route no type carries when the application starts; the PHP writes none, its
  administration lists the routes of the PHP handlers.

## Scripts

```bash
npm run build   # dist/: CommonJS, ES module, declarations
npm test        # real HTTP requests on a NestJS application, against what the PHP answered
```

Most cases read and write a database: `DB_URL` (`mysql://login:password@host:port/databaseName`), in a `.env` file
or in the environment. They create and drop tables of their own, named `nodeNestSsr_...`. Without `DB_URL` they
are skipped.

The values measured in PHP are in `tests/support/fixtures`.

## License

BSD-3-Clause. See [LICENSE.md](LICENSE.md).

## Author

Philippe Gaultier <philippe@blackcube.io>
