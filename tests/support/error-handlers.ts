/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { Entities } from '@blackcube/dcore';
import {
    Controller,
    ForbiddenException,
    Get,
    Header,
    HttpCode,
    ImATeapotException,
    Injectable,
    Module,
    NotFoundException,
    Req,
    ServiceUnavailableException,
} from '@nestjs/common';
import { CmsContent, CmsContentOrTag, CmsException } from '../../src/decorators/cms.decorators';
import { RoutingHandler } from '../../src/decorators/routing-handler.decorator';
import type { ISsrRequest } from '../../src/interfaces/ssr-request.interfaces';
import { DenyGuard, SiteHandler } from './site-handlers';

/**
 * The error handlers of the suite: one by its code, one by a range, one that throws. `failingPage()` is the handler
 * of a page, and throws.
 */
@Injectable()
export class ErrorPageHandler {
    @RoutingHandler({ route: 'failing-page' })
    failingPage(@CmsContent() content: Entities.Content): never {
        throw new NotFoundException(`${content.getName()} is gone`);
    }

    @RoutingHandler({ route: 'error-404', errorCode: 404 })
    notFound(
        @CmsContent() content: Entities.Content,
        @CmsException() exception: Error,
        @Req() request: ISsrRequest,
    ): Record<string, unknown> {
        return {
            page: content.getName(),
            message: exception.message,
            locale: request.locale ?? null,
            xeo: request.xeo === undefined ? null : [request.xeo.language, request.ogUrl ?? null],
            jsonLds: request.jsonLds ?? null,
            mdAlternateUrl: request.mdAlternateUrl ?? null,
        };
    }

    @RoutingHandler({ route: 'error-5xx', errorCodesRange: [500, 599] })
    @HttpCode(200)
    @Header('X-Handler', 'error-5xx')
    server(@CmsContentOrTag() element: Entities.Content | Entities.Tag, @CmsException() exception: Error): string {
        return `${element.getName()}: ${exception.message}`;
    }

    @RoutingHandler({ route: 'error-418', errorCode: 418 })
    teapot(): never {
        throw new Error('The error page is broken');
    }
}

/**
 * Routes of the application that throw.
 */
@Controller()
export class FailingController {
    @Get('failure')
    failure(): never {
        throw new Error('Unexpected');
    }

    @Get('forbidden')
    forbidden(): never {
        throw new ForbiddenException();
    }

    @Get('teapot')
    teapot(): never {
        throw new ImATeapotException('Short and stout');
    }

    @Get('unavailable')
    unavailable(): never {
        throw new ServiceUnavailableException('Come back later');
    }
}

/**
 * An application whose routes throw, without any error handler.
 */
@Module({
    controllers: [
        FailingController,
    ],
})
export class FailingModule {
}

/**
 * An application whose routes throw, with the handlers of the site and the error handlers.
 */
@Module({
    controllers: [
        FailingController,
    ],
    providers: [
        DenyGuard,
        ErrorPageHandler,
        SiteHandler,
    ],
})
export class ErrorSiteModule {
}
