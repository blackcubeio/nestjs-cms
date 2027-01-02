# The request: SEO, language, CSRF

## SEO data

With `xeo`, the routing writes the SEO data of the page on the request (`ISsrRequest`) and in the `locals` of the
response, where a view reads them without being given them: `xeo` and `ogUrl` when the page has a Xeo, `jsonLds`
when there are some. With `mdAlternate`, `mdAlternateUrl` is written the same way, and the answer carries
`Link: <…>; rel="alternate"; type="text/markdown"`.

## Markdown on the path of the page

The page of a Content or of a Tag also answers its markdown version on its own path, when the `Accept` header of
the request asks for it:

```
GET /about
Accept: text/markdown

200 OK
Content-Type: text/markdown; charset=utf-8
Vary: Accept
```

- The document is the one of `/about.md`.
- Markdown is asked for when `text/markdown` is listed with a quality that is not zero and not below the one of
  `text/html`. `*/*` and `text/*` do not ask for it: a browser keeps the HTML page.
- The handler of the page is called first. When it answers a redirection (a 3xx status), the redirection is
  written as it is.
- Every other answer of the page, HTML or markdown, carries `Vary: Accept`.
- A handler that writes its answer itself — `@Res()` without `passthrough` — is not negotiated: it has already
  answered.

There is no option, and `mdAlternate` does not change it.

## Language

The language of a request is `request.locale`; it is absent when no language is set and the module has no
`defaultLocale`.

- Before the route is resolved: the language of the cookie `locale` when the site handles it, else the one of
  `Accept-Language` when the site handles it, else `defaultLocale`, else none. `llms.txt`, `llms-full.txt` and the
  error pages are given in this language.
- When a `Content` or a `Tag` is resolved: its language, when the site handles it. It is written in the cookie
  `locale` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` on https, no lifetime).
- When the `Type` of that element carries `noLanguage`: nothing is set, the language read before the route stays
  and the cookie is left as it is. A language router is such an element: its handler reads `request.locale` and
  redirects to the home page of that language.

The site handles the active `Language` rows. `LocaleManager` is exported: `set(request, response, lang)` sets and
keeps a language, a language switch for instance.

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
