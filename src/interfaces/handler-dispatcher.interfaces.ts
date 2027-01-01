/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { NextFunction, Response } from 'express';
import type { ISsrRequest } from './ssr-request.interfaces';

/**
 * The call of a handler method through Nest: it is given the request, the response and the next function, and
 * gives what the method returns.
 */
export type IHandlerCall = (request: ISsrRequest, response: Response, next: NextFunction) => Promise<unknown>;

/**
 * A header a handler declares with `@Header()`, as Nest keeps it.
 */
export interface IResponseHeader {
    name: string;
    value: string | (() => string);
}

/**
 * What a handler left to write, when it does not answer itself: the method called, the value it returned, the
 * status it was given (the one of an error page), and the status its answer is written with.
 */
export interface IHandlerAnswer {
    callback: (...values: unknown[]) => unknown;
    result: unknown;
    givenStatusCode: number | null;
    statusCode: number;
}
