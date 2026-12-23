# Documentation — @blackcube/nestjs-cms

The Blackcube CMS in a NestJS application on Express, by one import: the settings read from the environment, the
database and the files given to `@blackcube/dcore`, a request routed to the handler of its page, the special routes and
the redirects, the error pages, the cache of the derived images, the language and the CSRF token of the visitor. The
application holds its own code only: its handlers, its widgets, its views.

## What this package gives you

```
  GET /about ──► CmsModule
                   ├─ cookies, CSRF, language
                   ├─ the slug /about of the host → a Content of type "page"
                   ├─ its Xeo, its JSON-LD, its markdown version
                   └─ @RoutingHandler({ route: 'page' })              a method of a provider of the application
                         show(@CmsContentOrTag() element, …)

  robots.txt, sitemap.xml, llms.txt, *.md, redirects                  answered by the module
  a route nothing answers, a thrown error                             → the error handler of their status
```

## Contents

| File | Topic |
|---|---|
| [installation.md](installation.md) | Install, the module, its options and its settings, what it mounts, the tests |
| [handlers.md](handlers.md) | Writing a handler, what it is given, the types, the error pages |
| [request.md](request.md) | The SEO data, the language, the CSRF token |

## When to use what

| You want to… | Use |
|---|---|
| Answer a type of page | a provider with `@RoutingHandler({ route })` |
| Read the element of the page | `@CmsContentOrTag()` |
| Answer a 404 or a 500 with a page of the CMS | `@RoutingHandler({ route, errorCode })` or `errorCodesRange` |
| Keep a path away from the CMS | `excludedPrefixes` |
| Protect a form | `CsrfService.getMaskedToken(request)`; the check is mounted |

## Conventions

- **A handler is a method of a controller** in everything but its URL: guards, pipes, interceptors, `@Render()`.
- **The settings bear the names of the PHP applications**: the two share one `.env`.
- **A request no handler answers goes on** to the controllers of the application.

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
