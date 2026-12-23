/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { IRequestUri, ISpecialText } from '@blackcube/ssr';
import { Injectable } from '@nestjs/common';
import { AbstractTextHandler } from './abstract-text.handler';

/**
 * Answers robots.txt for the requested host (`Blackcube\Ssr\Handlers\RobotsHandler`).
 */
@Injectable()
export class RobotsHandler extends AbstractTextHandler {
    protected async generate(uri: IRequestUri): Promise<ISpecialText | null> {
        return await this.specialText.generateRobots(uri);
    }
}
