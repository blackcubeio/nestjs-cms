/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Dcore } from '@blackcube/dcore';
import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';
import { Injectable } from '@nestjs/common';

const MEMORY_KEY = 'cms.csrf.token';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

/**
 * The CSRF token of a visitor, as the pages of a PHP Blackcube site write it: in the `csrf` meta of the head and in
 * the `_csrf` field of a form, masked anew each time it is written (`Yiisoft\Csrf\MaskedCsrfToken`,
 * `Yiisoft\Security\TokenMask`).
 *
 * The token is kept in the cookie `csrf` — the PHP keeps it in its session. A request is checked against it by
 * `CsrfMiddleware`.
 */
@Injectable()
export class CsrfService {
    static readonly COOKIE_NAME = 'csrf';

    static readonly HEADER_NAME = 'X-CSRF-Token';

    static readonly PARAMETER_NAME = '_csrf';

    /**
     * The token of the visitor under a random mask: the mask, then the token combined with it, in URL-safe base64.
     */
    getMaskedToken(request: ISsrRequest): string {
        const token = Buffer.from(this.getToken(request), 'utf8');
        const mask = randomBytes(token.length);
        const masked = Buffer.alloc(token.length);

        for (let index = 0; index < token.length; index++) {
            masked[index] = mask[index] ^ token[index];
        }

        return Buffer.concat([mask, masked]).toString('base64').replaceAll('+', '-').replaceAll('/', '_');
    }

    /**
     * Whether a request carries the token of its visitor: the masked token of the `_csrf` field of its body, else
     * the one of its `X-CSRF-Token` header, is the token of its cookie (`CsrfTokenMiddleware::validateCsrfToken()`).
     */
    validate(request: ISsrRequest): boolean {
        const kept = this.getKeptToken(request);
        const sent = this.getSentToken(request);
        let valid = false;

        if (kept !== null && sent !== null) {
            const expected = Buffer.from(kept, 'utf8');
            const given = this.unmask(sent);

            valid = given.length === expected.length && timingSafeEqual(given, expected) === true;
        }

        return valid;
    }

    /**
     * The token the cookie of a request keeps, when it is one this service wrote.
     */
    protected getKeptToken(request: ISsrRequest): string | null {
        const kept: unknown = (request.cookies as Record<string, unknown> | undefined)?.[CsrfService.COOKIE_NAME];

        return typeof kept === 'string' && TOKEN_PATTERN.test(kept) === true ? kept : null;
    }

    /**
     * The masked token a request sends: the field of its body when it is not empty, else its header.
     */
    protected getSentToken(request: ISsrRequest): string | null {
        const field: unknown = (request.body as Record<string, unknown> | undefined)?.[CsrfService.PARAMETER_NAME];
        const sent = typeof field === 'string' && field !== '' && field !== '0' ? field : request.get(CsrfService.HEADER_NAME);

        return typeof sent === 'string' && sent !== '' && sent !== '0' ? sent : null;
    }

    /**
     * The token of the visitor: the one of the cookie, else a new one, kept for the next requests.
     */
    protected getToken(request: ISsrRequest): string {
        const memory = Dcore.memory();
        let token = (memory?.get(MEMORY_KEY) ?? null) as string | null;

        if (token === null) {
            token = this.getKeptToken(request);

            if (token === null) {
                token = randomBytes(24).toString('base64url');
                request.res?.cookie(CsrfService.COOKIE_NAME, token, {
                    httpOnly: true,
                    path: '/',
                    sameSite: 'lax',
                    secure: request.protocol === 'https',
                });
            }
            memory?.set(MEMORY_KEY, token);
        }

        return token;
    }

    /**
     * The token a masked token holds (`TokenMask::remove()`): empty when the masked token is not a mask and a token
     * of the same length.
     */
    protected unmask(masked: string): Buffer {
        const decoded = Buffer.from(masked.replaceAll('-', '+').replaceAll('_', '/'), 'base64');
        const length = decoded.length / 2;
        const token = Buffer.alloc(Number.isInteger(length) === true ? length : 0);

        for (let index = 0; index < token.length; index++) {
            token[index] = decoded[index] ^ decoded[index + length];
        }

        return token;
    }
}
