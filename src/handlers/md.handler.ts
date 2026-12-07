/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { IRequestUri, ISpecialText } from '@blackcube/ssr';
import { Injectable } from '@nestjs/common';
import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';
import { AbstractTextHandler } from './abstract-text.handler';

/**
 * Answers the markdown version of a page (`Blackcube\Ssr\Handlers\MdHandler`): the path of the page, without the
 * markdown suffix, is what the routing gives the handler.
 */
@Injectable()
export class MdHandler extends AbstractTextHandler {
    protected async generate(uri: IRequestUri, request: ISsrRequest): Promise<ISpecialText | null> {
        const data = request.handlerData as { path: string };

        return await this.specialText.generateMd(uri, data.path);
    }
}
