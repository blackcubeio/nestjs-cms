# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added

- `timezone` (`APP_TIMEZONE`): the time zone the publication dates of the contents are compared in.

### Changed

- Without `APP_TIMEZONE`, the publication dates are compared in UTC, whatever the time zone of the database server.
- `@blackcube/query` 1.1.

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
