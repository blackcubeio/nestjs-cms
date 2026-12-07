/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { IErrorCodes, IHandlerClass } from '@blackcube/ssr';
import type { CmsParameterType } from '../enums/cms-parameter.enums';

/**
 * What `@RoutingHandler()` is given: the route, and for an error handler the status code or the range of status
 * codes it answers. `method` is read on a class only: the name of the method that answers, `handle` when absent.
 */
export interface IRoutingHandlerOptions {
    errorCode?: number | null;
    errorCodesRange?: number[] | null;
    method?: string;
    route: string;
}

/**
 * A parameter of a handler method that is given a CMS entity or the error: its position and what it is given.
 */
export interface ICmsParameter {
    index: number;
    type: CmsParameterType;
}

/**
 * A decorated handler found among the providers: its route, its class, its method and, for an error handler, the
 * status codes it answers.
 */
export interface IExploredHandler {
    errorCodes: IErrorCodes | null;
    handlerClass: IHandlerClass;
    method: string;
    route: string;
}
