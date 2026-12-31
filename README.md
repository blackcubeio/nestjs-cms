# @blackcube/nestjs-cms

The Blackcube CMS in a NestJS application on Express, by one import: the settings read from the environment, the
database and the files given to `@blackcube/dcore`, a request routed to the handler of its page, the special routes and
the redirects, the error pages, the cache of the derived images, the language and the CSRF token of the visitor. The
application holds its own code only: its handlers, its widgets, its views.

Documentation: [docs/](docs/index.md) for developers, [llm-doc/](llm-doc/index.md) for LLMs — both shipped in the
package.

## Installation

```bash
npm install @blackcube/nestjs-cms
```

## Usage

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

| | |
|---|---|
| [docs/installation.md](docs/installation.md) | Install, the module, its options and its settings, what it mounts, the tests |
| [docs/handlers.md](docs/handlers.md) | Writing a handler, what it is given, the types, the error pages |
| [docs/request.md](docs/request.md) | The SEO data, the language, the CSRF token |

## Related packages

| Package | |
|---|---|
| [`blackcube/ssr`](https://packagist.org/packages/blackcube/ssr) ([GitHub](https://github.com/blackcubeio/ssr)) | the PHP original, with its Yii, Slim and Laravel bindings |
| [`axum-cms`](https://crates.io/crates/axum-cms) ([GitHub](https://github.com/blackcubeio/axum-cms)) | the binding for axum |

## Tests

`npm test`: real HTTP requests on a NestJS application, against what the PHP answered. See
[docs/installation.md](docs/installation.md).

## License

BSD-3-Clause, see [LICENSE.md](LICENSE.md).
