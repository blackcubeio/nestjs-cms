# The request: SEO, language, CSRF

## SEO data

With `xeo`, the routing writes the SEO data of the page on the request (`ISsrRequest`) and in the `locals` of the
response, where a view reads them without being given them: `xeo` and `ogUrl` when the page has a Xeo, `jsonLds`
when there are some. With `mdAlternate`, `mdAlternateUrl` is written the same way, and the answer carries
`Link: <…>; rel="alternate"; type="text/markdown"`.

## Language

The language of a request is `request.locale`; it is absent when no language is set and the module has no
`defaultLocale`.

- Before the route is resolved: the language of the cookie `locale` when the site handles it, else the one of
  `Accept-Language` when the site handles it, else `defaultLocale`, else none. `llms.txt`, `llms-full.txt` and the
  error pages are given in this language.
- When a `Content` or a `Tag` is resolved: its language, when the site handles it. It is written in the cookie
  `locale` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` on https, no lifetime).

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
