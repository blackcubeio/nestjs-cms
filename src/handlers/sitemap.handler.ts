/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { IRequestUri, ISpecialText } from '@blackcube/ssr';
import { Injectable } from '@nestjs/common';
import { AbstractTextHandler } from './abstract-text.handler';

/**
 * Answers sitemap.xml for the requested host (`Blackcube\Ssr\Handlers\SitemapHandler`).
 */
@Injectable()
export class SitemapHandler extends AbstractTextHandler {
    protected async generate(uri: IRequestUri): Promise<ISpecialText | null> {
        return await this.specialText.generateSitemap(uri);
    }
}
