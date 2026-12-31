# Changelog

All notable changes to this project will be documented in this file.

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
