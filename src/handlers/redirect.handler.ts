/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { Injectable, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';

/**
 * Answers the redirection declared on a slug (`Blackcube\Ssr\Handlers\RedirectHandler`): the status of the slug and
 * its target in `Location`, without a body. The routing gives the handler both.
 */
@Injectable()
export class RedirectHandler {
    handle(@Req() request: ISsrRequest, @Res() response: Response): void {
        const data = request.handlerData as { httpCode: number; redirectUrl: string };

        response.status(data.httpCode);
        response.setHeader('Location', data.redirectUrl);
        response.end();
    }
}
