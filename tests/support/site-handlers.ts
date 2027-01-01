/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { Dcore, type Element, Entities } from '@blackcube/dcore';
import { phpJsonEncode } from '@blackcube/php-compat';
import {
    All,
    type CanActivate,
    Controller,
    Header,
    HttpCode,
    Injectable,
    Query,
    Render,
    Req,
    Res,
    UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CmsContent, CmsContentOrTag, CmsElement, CmsSlug, CmsTag } from '../../src/decorators/cms.decorators';
import { RoutingHandler } from '../../src/decorators/routing-handler.decorator';
import type { ISsrRequest } from '../../src/interfaces/ssr-request.interfaces';
import { describeXeo } from './measured-ssr';

const JSON_FLAGS = { unescapedSlashes: true, unescapedUnicode: true };

/**
 * A guard that lets nothing in.
 */
@Injectable()
export class DenyGuard implements CanActivate {
    canActivate(): boolean {
        return false;
    }
}

/**
 * The handlers of the site of the measure. `show()` is the handler the PHP measure ran (`ProbeHandler::show()`): it
 * answers what the middleware wrote on the request. The others answer the ways a handler may answer.
 */
@Injectable()
export class SiteHandler {
    /** What `memory()` read back from the memory of dcore, by the id of the request. */
    readonly memories: Array<[string, unknown]> = [];

    protected release: (() => void) | null = null;

    protected waiting = 0;

    @RoutingHandler({ route: 'guarded' })
    @UseGuards(DenyGuard)
    guarded(): string {
        return 'guarded';
    }

    /**
     * Writes the id of the request in the memory of dcore, waits for a second request to do the same, and reads the
     * memory back.
     */
    @RoutingHandler({ route: 'memory' })
    async memory(@Query('id') id: string): Promise<string> {
        Dcore.memory()?.set('probe', id);
        this.waiting++;

        if (this.waiting < 2) {
            await new Promise<void>((resolve) => {
                this.release = resolve;
            });
        } else if (this.release !== null) {
            this.release();
        }

        this.memories.push([id, Dcore.memory()?.get('probe')]);

        return 'memory';
    }

    @RoutingHandler({ route: 'passthrough' })
    passthrough(@CmsContent() content: Entities.Content, @Res({ passthrough: true }) response: Response): string {
        response.setHeader('X-Handler', 'passthrough');

        return content.getName();
    }

    @RoutingHandler({ route: 'redirected' })
    @HttpCode(302)
    @Header('Location', '/about')
    redirected(@CmsContent() content: Entities.Content): string {
        return content.getName();
    }

    @RoutingHandler({ route: 'rendered' })
    @Render('page')
    rendered(@CmsContent() content: Entities.Content): { title: string } {
        return { title: content.getName() };
    }

    @RoutingHandler({ route: 'page' })
    show(
        @Req() request: ISsrRequest,
        @CmsContentOrTag() element: Entities.Content | Entities.Tag,
        @Res() response: Response,
    ): void {
        const body = phpJsonEncode({
            element: [element instanceof Entities.Content ? 'Content' : 'Tag', element.getName()],
            xeo: describeXeo(request.xeo ?? null),
            ogUrl: request.ogUrl ?? null,
            jsonLds: request.jsonLds === undefined ? null : phpJsonEncode(request.jsonLds, JSON_FLAGS),
            mdAlternateUrl: request.mdAlternateUrl ?? null,
            locale: request.locale ?? null,
        }, JSON_FLAGS);

        response.status(200);
        response.setHeader('Content-Type', 'application/json');
        response.end(body);
    }

    @RoutingHandler({ route: 'tag-only' })
    tagOnly(@CmsTag() tag: Entities.Tag): string {
        return tag.getName();
    }

    @RoutingHandler({ route: 'value' })
    @HttpCode(203)
    @Header('X-Handler', 'value')
    value(
        @CmsContent() content: Entities.Content,
        @CmsSlug() slug: Entities.Slug,
        @CmsElement() element: Element,
        @Query('x') x: string,
    ): Record<string, unknown> {
        return {
            content: content.getName(),
            slug: slug.getPath(),
            element: element.constructor.name,
            x,
        };
    }
}

/**
 * The rest of the application: it answers what the next handler of the measure answers, and says whether it runs in
 * a scope of dcore and the language of the request when it has one.
 */
@Controller()
export class NextController {
    @All('{*path}')
    next(@Req() request: ISsrRequest, @Res() response: Response): void {
        response.status(404);
        response.setHeader('X-Scope', Dcore.memory() === null ? 'none' : 'open');

        if (request.locale !== undefined) {
            response.setHeader('X-Locale', request.locale);
        }

        response.end('next');
    }
}
