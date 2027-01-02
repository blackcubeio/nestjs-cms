# nestjs-cms — One request

## Order

1. `cookie-parser`: `request.cookies`.
2. `CsrfMiddleware`: a request that changes something must carry the token (below).
3. `SsrRoutingMiddleware.use()`: the whole rest of the request, the controllers of the application included, runs inside `Dcore.scope()` (`src/ssr-routing.middleware.ts:109-113`).
4. A request no handler answers goes on (`next()`): the controllers of the application answer it; when nothing does, Nest throws a `NotFoundException` and `CmsExceptionFilter` answers.

## Routing (`SsrRoutingMiddleware.process()`, `src/ssr-routing.middleware.ts:184-239`)

`SsrRoutingMiddleware extends AbstractSsrRouting` of `@blackcube/ssr` (its `llm-doc`, `routing.md`).

| Step | What |
|---|---|
| 1 | with `locale`: `localeManager.applyLocale(request)` |
| 2 | `uri = RequestUri.from(request)`; the path loses its leading slashes |
| 3 | `findHandler(uri.host, path)`: excluded prefix → nothing; special route; slug of the host → redirect or element |
| 4 | no descriptor → `next()` |
| 5 | `data = await descriptor.getData()`; the slug id and the language of the element are read from it |
| 6 | with `locale`, a language, and a descriptor whose `isNoLanguage()` is `false`: `localeManager.set(request, response, languageId)`. The Type of the element carries `noLanguage` → nothing is set, `request.locale` stays the one of step 1 and the cookie is not written |
| 7 | the SEO data are written (`prepareDispatch()`), and the `Link` header of the markdown version is appended |
| 8 | `handlerDispatcher.call(descriptor, data, request, response, next)`: the handler is called. It answered itself (`null`) → nothing more |
| 9 | for an element with a slug whose answer is not a redirection (`answer.statusCode` outside 300–399): `negotiatedMarkdownHandler(path, request.headers.accept ?? '')` of ssr, and `Vary: Accept` is appended |
| 10 | a markdown descriptor → the headers the handler set are removed, the SEO data and the `Link` header are taken back (`resetDispatch()`), and the `md` handler is dispatched with `{ path }`; otherwise `handlerDispatcher.write(answer, response)` |

## Markdown on the path of the page (`:210-237`)

The page of a Content or of a Tag answers the document of `<path>.md` on its own path when the `Accept` header asks for markdown: `text/markdown` listed, with a quality that is not zero and not below the one of `text/html`; `*/*` does not ask for it (ssr, `routing.md`). The answer is the one of `MdHandler`: 200, `text/markdown; charset=utf-8`, `Vary: Accept`, no `Link` header.

- The handler of the page is called first. A redirection it answers — `@HttpCode(302)` with a `Location` header, a status set on a `@Res({ passthrough: true })` response — is written as it is, without `Vary`.
- Every other answer the module writes carries `Vary: Accept`, HTML or markdown.
- A handler that answers itself (`@Res()` or `@Next()` without `passthrough`) is not negotiated: its answer has left when the routing looks at it, and it carries no `Vary`. A handler that redirects this way is answered as it is.
- No option: it does not depend on `mdAlternate`. An error thrown by the handler of the page goes to `CmsExceptionFilter`, as before.

`RequestUri` (`src/helpers/request-uri.ts`), measured on the build, 2026-12-09, for `originalUrl` `/a-propos?x=1`, `protocol` `https`, `hostname` `www.site.test`:

| Call | Result |
|---|---|
| `RequestUri.from(request)` | `{ scheme: 'https', host: 'www.site.test', path: '/a-propos' }` |
| `RequestUri.toUrl(request)`, `request.host` = `www.site.test:443` | `https://www.site.test/a-propos?x=1` |
| `RequestUri.toUrl(request)`, `request.host` = `www.site.test:8443` | `https://www.site.test:8443/a-propos?x=1` |

The scheme and the host are the ones Express reads; `CmsModule` sets `trust proxy`, so behind a proxy they are the ones of `X-Forwarded-Proto` and `X-Forwarded-Host`.

## `ISsrRequest` (`src/interfaces/ssr-request.interfaces.ts`)

`ISsrRequest extends Request` of Express. Every member is optional.

| Member | Written by | Value |
|---|---|---|
| `locale?: string` | `LocaleManager` | the language of the request, absent when none is set |
| `handlerData?: IHandlerData` | `HandlerDispatcher` | what the handler is given: the `@Cms*()` parameters read it |
| `xeo?: Xeo`, `ogUrl?: string` | the routing, with `xeo` | the Xeo of the page, its links on the host of the request; the URL of `og:url` |
| `jsonLds?: Array<Record<string, unknown>>` | the routing, with `xeo` | the JSON-LD objects, when there are some |
| `mdAlternateUrl?: string` | the routing, with `mdAlternate` | the URL of the markdown version |
| `errorPageException?: unknown` | `CmsExceptionFilter` | the error whose page is being built, for the time it is |

## SEO data (`prepareDispatch()`, `:138-170`)

For a resolved element with a slug, `buildXeoData()` of ssr (its `llm-doc`, `seo.md`), then:

| Condition | Written on `request` and on `response.locals` |
|---|---|
| the page has a Xeo | `xeo`, `ogUrl` |
| at least one JSON-LD object | `jsonLds` |
| a markdown version | `mdAlternateUrl`, and the header `Link: <url>; rel="alternate"; type="text/markdown"` is appended to the answer |

A view reads `xeo`, `ogUrl`, `jsonLds` and `mdAlternateUrl` from the `locals` without being given them. The module writes no tag: the view writes the head.

## Language (`LocaleManager`, `src/services/locale-manager.ts`)

| Method | Behaviour |
|---|---|
| `await applyLocale(request)` | `request.locale` = the cookie `locale` when the site handles it, else the language of `Accept-Language` when the site handles it; else the `request.locale` the application gave; else the option `defaultLocale`; else nothing is set (`:42-56`) |
| `get(request): string` | `request.locale`, `''` when there is none |
| `await set(request, response, lang)` | when the site handles `lang`: `request.locale = lang`, and the cookie `locale` is written — `httpOnly`, `path: '/'`, `sameSite: 'lax'`, `secure` on https, no lifetime. Another language is ignored (`:69-79`) |

- The site handles the active `Language` rows (`Locale` of ssr).
- `LocaleManager.COOKIE_NAME` = `'locale'`.
- A resolved `Content` or `Tag` sets the language of the request to its own; a special route, a redirect and an error page do not.
- `AcceptLanguage.extractPrimaryLanguage(header, defaultLocale?)` reads the header as the ICU of PHP does (`@blackcube/php-compat`). Measured on the build, 2026-12-09, with `defaultLocale` `en_US`: `''` → `''`; `'fr-FR,fr;q=0.9,en;q=0.8'` → `fr`; `'en-GB;q=0.5, de'` → `de`; `'zz'` (no match) → `en`.

## Error pages (`CmsExceptionFilter`, `src/filters/cms-exception.filter.ts`)

A filter of the whole application (`@Catch()`, `extends BaseExceptionFilter`). It answers a route nothing answers and an error thrown anywhere while a request is answered.

1. The status: the one of an `HttpException`, the `statusCode` of an HTTP error of a library, else 500 (`:119-129`).
2. Not an HTTP context, or headers already sent → Nest answers.
3. What the routing wrote for the page is taken back: `xeo`, `ogUrl`, `jsonLds`, `mdAlternateUrl` on the request and in the `locals`, and the `Link` header of the markdown version (`resetDispatch()`, `src/ssr-routing.middleware.ts:91-107`).
4. `routeProvider.getErrorHandlerInfo(status)`: the handler of that exact code, else the first one whose range holds it. None → Nest answers.
5. `handlerDescriptorFactory.fromError(route, localeManager.get(request))`: the first `Content` or `Tag` whose type has that route, in the language of the request first, then in any (`dcore/src/services/handler-descriptor-factory.ts:57-69`). None → Nest answers.
6. The Xeo of that element is written on the request and in the `locals` (`xeo`, `ogUrl`), without JSON-LD and without a markdown version (`prepareErrorDispatch()`, `:70-85`).
7. The handler is dispatched with its data and the exception, and the status: `@CmsException()` gives the exception, the status replaces `@HttpCode()`.
8. When the error page itself throws: `CMS error handler failed, default error page used instead` is logged with the stack, and Nest answers (`:73-88`).

Outside a scope of dcore — an error thrown by the CSRF check or by the routing itself — the page is built in a scope of its own (`:74-76`). An error page reads the language of the request; it does not set it.

```typescript
@Injectable()
export class ErrorHandler {
    @RoutingHandler({ route: 'error-404', errorCode: 404 })
    @Render('error')
    notFound(@CmsContent() content: Entities.Content, @CmsException() exception: Error): { title: string | null; message: string } {
        return { title: content.getName(), message: exception.message };
    }
}
```

The element of an error page is created in the administration: a content, or a tag, whose type is the one written for the route (`error-404` here).

## CSRF (`CsrfService`, `src/services/csrf.service.ts`; `CsrfMiddleware`, `src/middlewares/csrf.middleware.ts`)

| | |
|---|---|
| Cookie | `CsrfService.COOKIE_NAME` = `'csrf'`: the token, 32 characters of `[A-Za-z0-9_-]`; `httpOnly`, `path: '/'`, `sameSite: 'lax'`, `secure` on https, no lifetime |
| Field of a form | `CsrfService.PARAMETER_NAME` = `'_csrf'` |
| Header | `CsrfService.HEADER_NAME` = `'X-CSRF-Token'` |
| Methods not checked | `CsrfMiddleware.SAFE_METHODS` = `['GET', 'HEAD', 'OPTIONS']` |
| Refusal | `UnprocessableEntityException`: status 422, answered by the error page of the CMS for 422 when there is one |

- `csrfService.getMaskedToken(request): string` — the token of the visitor under a random mask, in URL-safe base64: the value to write in the page, another one at each call. The first call for a visitor without the cookie writes the cookie; within a scope of dcore the token is read once (`:88-108`).
- `csrfService.validate(request): boolean` — the `_csrf` field of the body when it is a non-empty string, else the header, unmasked, must be the token of the cookie; compared in constant time (`:51-64`).

Measured on the build, 2026-12-09:

| Case | Result |
|---|---|
| first `getMaskedToken()` without a cookie | one cookie `csrf` written, a token of 32 characters; a masked token of 88 characters |
| two calls with the cookie | no cookie written, two different masked tokens |
| `validate()` — masked token in `_csrf` | `true` |
| `validate()` — masked token in `X-CSRF-Token`, no field, or an empty field | `true` |
| `validate()` — nothing sent; the raw token sent; a cookie that is not a token; no cookie | `false` |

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
        return { title: element.getName(), csrf: this.csrfService.getMaskedToken(request) };
    }
}
```

The view writes `<input type="hidden" name="_csrf" value="…">` in a form, or a meta a script reads to send the value back in `X-CSRF-Token`. A page of the CMS is asked by its URL whatever the method: the same handler answers the `GET` and the `POST` of a form; `request.method` tells them apart.
