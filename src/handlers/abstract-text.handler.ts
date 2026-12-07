/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { type IRequestUri, type ISpecialText, SpecialText } from '@blackcube/ssr';
import { Injectable, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequestUri } from '../helpers/request-uri';
import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';

/**
 * Base of the handlers that answer a generated text document — robots.txt, sitemap.xml, llms.txt, markdown
 * (`Blackcube\Ssr\Handlers\AbstractTextHandler`).
 *
 * The document comes from `SpecialText` of `@blackcube/ssr`: 200 with its text, its `Content-Type` and its `Vary`;
 * 404 without a body when there is none — unknown host, or nothing to write.
 */
@Injectable()
export abstract class AbstractTextHandler {
    constructor(
        protected readonly specialText: SpecialText,
    ) {
    }

    async handle(@Req() request: ISsrRequest, @Res() response: Response): Promise<void> {
        const text = await this.generate(RequestUri.from(request), request);

        if (text === null) {
            response.status(404).end();
        } else {
            response.status(200);
            response.setHeader('Content-Type', text.contentType);

            if (text.vary !== null) {
                response.setHeader('Vary', text.vary);
            }

            response.end(text.content);
        }
    }

    /**
     * The document of the request, `null` when there is none.
     */
    protected abstract generate(uri: IRequestUri, request: ISsrRequest): Promise<ISpecialText | null>;
}
