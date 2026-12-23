# Handlers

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
