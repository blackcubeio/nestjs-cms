/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { IRequestUri } from '@blackcube/ssr';
import type { Request } from 'express';

/**
 * The URI of a request, as the PSR-7 request of the PHP gives it (`$request->getUri()`).
 *
 * The scheme and the host are the ones Express reads: behind a proxy they follow the `trust proxy` setting of the
 * application. The path and the query string are read from `originalUrl`: the URL as the client wrote it, wherever
 * the middleware is mounted.
 */
export class RequestUri {
    /**
     * The scheme, the host without its port and the path as written (`getScheme()`, `getHost()`, `getPath()`).
     */
    static from(request: Request): IRequestUri {
        const url = request.originalUrl;
        const queryStart = url.indexOf('?');

        return {
            scheme: request.protocol,
            host: request.hostname ?? '',
            path: queryStart === -1 ? url : url.substring(0, queryStart),
        };
    }

    /**
     * The whole URL of the request (`(string) $request->getUri()`): the port is written unless it is the one of the
     * scheme.
     */
    static toUrl(request: Request): string {
        const host = request.host ?? '';
        const schemePort = request.protocol === 'https' ? ':443' : ':80';
        const authority = host.endsWith(schemePort) === true
            ? host.substring(0, host.length - schemePort.length)
            : host;

        return `${request.protocol}://${authority}${request.originalUrl}`;
    }
}
