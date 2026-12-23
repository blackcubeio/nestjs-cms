/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { IRequestUri, ISpecialText } from '@blackcube/ssr';
import { Injectable } from '@nestjs/common';
import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';
import { AbstractTextHandler } from './abstract-text.handler';

/**
 * Answers llms-full.txt in the language of the request (`Blackcube\Ssr\Handlers\LlmFullHandler`).
 */
@Injectable()
export class LlmFullHandler extends AbstractTextHandler {
    protected async generate(uri: IRequestUri, request: ISsrRequest): Promise<ISpecialText | null> {
        return await this.specialText.generateLlmsFull(uri, request.locale ?? null);
    }
}
