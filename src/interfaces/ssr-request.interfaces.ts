/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { IHandlerData, Xeo } from '@blackcube/dcore';
import type { Request } from 'express';

/**
 * The request of a page of the CMS: what the routing middleware writes on it, under the names of the attributes of
 * the PSR-7 request of the PHP (`Blackcube\Ssr\PsrSsrRoutingMiddleware::prepareDispatch()`). A property the
 * middleware did not write is absent.
 *
 * `xeo`, `ogUrl`, `jsonLds` and `mdAlternateUrl` are also written in the `locals` of the response: a view reads them
 * without being given them by its handler.
 */
export interface ISsrRequest extends Request {
    /** The error whose page is being built, for the time it is. */
    errorPageException?: unknown;

    /** What the handler of the request is given: the values the `@Cms*()` parameters read. */
    handlerData?: IHandlerData;

    /** The JSON-LD objects of the page, when there are some. */
    jsonLds?: Array<Record<string, unknown>>;

    /** The language of the request, when one is set. */
    locale?: string;

    /** The URL of the markdown version of the page, when it has one. */
    mdAlternateUrl?: string;

    /** The URL of `og:url`, with `xeo`. */
    ogUrl?: string;

    /** The Xeo of the page, its links on the host of the request. */
    xeo?: Xeo;
}
