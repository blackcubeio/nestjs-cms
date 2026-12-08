/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';
import { Injectable, type NestMiddleware, UnprocessableEntityException } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { CsrfService } from '../services/csrf.service';

/**
 * Refuses a request that changes something and does not carry the CSRF token of its visitor
 * (`Yiisoft\Csrf\CsrfTokenMiddleware`): any method but `GET`, `HEAD` and `OPTIONS` is checked, and a refused request
 * is answered the status 422.
 *
 * The refusal is an exception of Nest: the error page of the CMS for the status 422 answers it when there is one.
 */
@Injectable()
export class CsrfMiddleware implements NestMiddleware {
    static readonly SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

    constructor(
        protected readonly csrfService: CsrfService,
    ) {
    }

    use(request: ISsrRequest, _response: Response, next: NextFunction): void {
        if (CsrfMiddleware.SAFE_METHODS.includes(request.method) === false && this.csrfService.validate(request) === false) {
            throw new UnprocessableEntityException();
        }

        next();
    }
}
