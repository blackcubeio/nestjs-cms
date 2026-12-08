/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { Element, Entities } from '@blackcube/dcore';
import { Injectable } from '@nestjs/common';
import {
    CmsContent,
    CmsContentOrTag,
    CmsElement,
    CmsException,
    CmsSlug,
    CmsTag,
} from '../../src/decorators/cms.decorators';
import { RoutingHandler } from '../../src/decorators/routing-handler.decorator';

/**
 * The handlers of the measure (`php-handlers.json`): the PHP classes the probe scanned, written here with the
 * decorators. Same routes, same status codes and ranges, same parameters in the same order — a parameter the PHP
 * types with a CMS class carries the decorator of that class here.
 */

/**
 * `Probe\Handlers\PageHandler`: the attribute on the class, `__invoke()` in PHP, `handle()` here.
 */
@RoutingHandler({ route: 'page' })
@Injectable()
export class PageHandler {
    handle(@CmsContentOrTag() element: Entities.Content | Entities.Tag, other: string): string {
        return `page ${String(element)} ${other}`;
    }
}

/**
 * `Probe\Handlers\BlogHandler`: normal routes on methods, four of them with an invalid range.
 */
@Injectable()
export class BlogHandler {
    @RoutingHandler({ route: 'article' })
    show(@CmsContent() article: Entities.Content, other: string, @CmsSlug() slug: Entities.Slug): string {
        return `article ${String(article)} ${other} ${String(slug)}`;
    }

    @RoutingHandler({ route: 'tag' })
    list(@CmsElement() element: Element, @CmsTag() tag: Entities.Tag): string {
        return `tag ${String(element)} ${String(tag)}`;
    }

    @RoutingHandler({ route: 'plain' })
    plain(@CmsException() exception: Error, @CmsContent() content: Entities.Content): string {
        return `plain ${exception.message} ${String(content)}`;
    }

    @RoutingHandler({ route: 'reversed-range', errorCodesRange: [599, 500] })
    reversedRange(@CmsContent() content: Entities.Content, @CmsException() exception: Error): string {
        return `reversed-range ${String(content)} ${exception.message}`;
    }

    @RoutingHandler({ route: 'short-range', errorCodesRange: [500] })
    shortRange(@CmsTag() tag: Entities.Tag): string {
        return `short-range ${String(tag)}`;
    }

    @RoutingHandler({ route: 'long-range', errorCodesRange: [400, 450, 499] })
    longRange(): string {
        return 'long-range';
    }

    @RoutingHandler({ route: 'empty-range', errorCodesRange: [] })
    emptyRange(): string {
        return 'empty-range';
    }

    @RoutingHandler({ route: 'replaced' })
    replaced(@CmsContent() content: Entities.Content): string {
        return `replaced ${String(content)}`;
    }
}

/**
 * `Probe\Handlers\ErrorsHandler`: error handlers on methods, by code, by range, by both.
 */
@Injectable()
export class ErrorsHandler {
    @RoutingHandler({ route: 'error-404', errorCode: 404 })
    notFound(@CmsContentOrTag() element: Entities.Content | Entities.Tag, @CmsException() exception: Error): string {
        return `error-404 ${String(element)} ${exception.message}`;
    }

    @RoutingHandler({ route: 'error-5xx', errorCodesRange: [500, 599] })
    server(@CmsException() exception: Error, @CmsContent() content: Entities.Content): string {
        return `error-5xx ${exception.message} ${String(content)}`;
    }

    @RoutingHandler({ route: 'error-teapot', errorCode: 418, errorCodesRange: [400, 499] })
    teapot(): string {
        return 'error-teapot';
    }

    @RoutingHandler({ route: 'error-single', errorCodesRange: [503, 503] })
    single(@CmsException() exception: Error): string {
        return `error-single ${exception.message}`;
    }

    @RoutingHandler({ route: 'error-replaced', errorCode: 410 })
    replaced(@CmsContent() content: Entities.Content): string {
        return `error-replaced ${String(content)}`;
    }

    @RoutingHandler({ route: 'error-code-bad-range', errorCode: 429, errorCodesRange: [499, 400] })
    codeBadRange(@CmsException() exception: Error): string {
        return `error-code-bad-range ${exception.message}`;
    }
}

/**
 * `Probe\Handlers\ForbiddenHandler`: an error handler by its class, `__invoke()` in PHP, `handle()` here.
 */
@RoutingHandler({ route: 'error-403', errorCode: 403 })
@Injectable()
export class ForbiddenHandler {
    handle(@CmsTag() tag: Entities.Tag, @CmsException() exception: Error): string {
        return `error-403 ${String(tag)} ${exception.message}`;
    }
}

/**
 * `Probe\Config\ConfigHandler`: named by the configuration only, it carries no `@RoutingHandler()`.
 */
@Injectable()
export class ConfigHandler {
    error(@CmsException() exception: Error, @CmsTag() tag: Entities.Tag): string {
        return `config-error ${exception.message} ${String(tag)}`;
    }

    show(@CmsSlug() slug: Entities.Slug, @CmsException() exception: Error): string {
        return `config-show ${String(slug)} ${exception.message}`;
    }
}
