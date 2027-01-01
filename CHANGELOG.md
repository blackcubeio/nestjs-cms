# Changelog

All notable changes to this project will be documented in this file.

## [1.1.0] - 2027-01-01

### Added

- The page of a Content or of a Tag answers its markdown version on its own path when the `Accept` header of the
  request asks for `text/markdown` (listed, with a quality that is not zero and not below the one of `text/html`;
  `*/*` does not ask for it). The document is the one of `<path>.md`. A redirection answered by the handler of the
  page is written as it is. The other answers of the page carry `Vary: Accept`. A handler that answers itself with
  `@Res()` is not negotiated (`docs/request.md`, `llm-doc/request.md`).
- `HandlerDispatcher.call()` calls a handler without writing its answer and `write()` writes it; `dispatch()` is
  the two in a row, as before.
- A page whose type carries `noLanguage` leaves the language of the request as it is: the language of the element is
  not set on it and the `locale` cookie is not written (`docs/request.md`, `llm-doc/request.md`).

### Changed

- Requires `@blackcube/dcore` and `@blackcube/ssr` `^1.1`.

## [1.0.2] - 2026-12-31

### Fixed

- Without `APP_TIMEZONE`, the time zone of the database server is kept, as in 1.0.0. 1.0.1 compared the publication
  dates in UTC.

## [1.0.1] - 2026-12-24

### Fixed

- The publication dates of the contents are compared in the time zone of `APP_TIMEZONE` (option `timezone`), in UTC
  without it. They were compared in the one of the database server. The option is the one of `@blackcube/query` 1.0.1.

## [1.0.0] - 2026-12-23

Initial release.

- `CmsModule`: the CMS mounted by one import, its settings read from the options or from the environment.
- `@RoutingHandler()` and the parameter decorators `@CmsContent()`, `@CmsTag()`, `@CmsContentOrTag()`, `@CmsElement()`,
  `@CmsSlug()` and `@CmsException()`.
- The special routes, the redirects, the error pages, the SEO data, the language, the CSRF token, the cache of the
  derived images.
- `defaultLocale`: the language of a request that asks for none the site handles, `llms.txt` included.
- `TypeRegistrar`: a type written at start-up for each route no type carries.
- `SsrModule`: the routing alone, for an application that configures `@blackcube/dcore` itself.
- Documentation: `docs/` for developers, `llm-doc/` for LLMs, shipped in the package.
