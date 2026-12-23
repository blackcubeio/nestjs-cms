/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { Locale } from '@blackcube/ssr';
import { Inject, Injectable } from '@nestjs/common';
import { getRequestCookie } from '@nestjs/core/helpers/cookies/request-cookies.js';
import type { Response } from 'express';
import { AcceptLanguage } from '../helpers/accept-language';
import type { ISsrModuleOptions } from '../interfaces/ssr-module.interfaces';
import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';
import { SSR_MODULE_OPTIONS } from '../ssr.module-definition';

/**
 * The language of a request (`Blackcube\Ssr\YiiLocaleManager`). The languages the site handles are the active
 * `Language` rows (`Locale` of `@blackcube/ssr`).
 *
 * The current language is the `locale` of the request: nothing is kept here from a request to the next one. Between
 * two requests the language is kept in the cookie `locale` — the PHP keeps it in its session, under the same name.
 */
@Injectable()
export class LocaleManager {
    static readonly COOKIE_NAME = 'locale';

    /** The language of a request that asks for none the site handles (`LocaleProvider` of the PHP). */
    protected readonly defaultLocale: string | null;

    constructor(
        protected readonly locale: Locale,
        @Inject(SSR_MODULE_OPTIONS) options: ISsrModuleOptions,
    ) {
        this.defaultLocale = options.defaultLocale ?? null;
    }

    /**
     * The language of a request before its route is resolved: the one of the cookie when the site handles it, else
     * the one of `Accept-Language` when the site handles it, else the one
     * the application gave the request, else the default one of the module, else none.
     */
    async applyLocale(request: ISsrRequest): Promise<void> {
        const kept: unknown = getRequestCookie(request, LocaleManager.COOKIE_NAME);
        const browser = AcceptLanguage.extractPrimaryLanguage(request.headers['accept-language'] ?? '');
        let lang = request.locale ?? this.defaultLocale;

        if (typeof kept === 'string' && await this.locale.isSupported(kept) === true) {
            lang = kept;
        } else if (browser !== '' && await this.locale.isSupported(browser) === true) {
            lang = browser;
        }

        if (lang !== null) {
            request.locale = lang;
        }
    }

    /**
     * The current language of a request, an empty string when it has none.
     */
    get(request: ISsrRequest): string {
        return request.locale ?? '';
    }

    /**
     * Set the current language of a request and keep it for the next ones. A language the site does not handle is
     * ignored.
     */
    async set(request: ISsrRequest, response: Response, lang: string): Promise<void> {
        if (await this.locale.isSupported(lang) === true) {
            request.locale = lang;
            response.cookie(LocaleManager.COOKIE_NAME, lang, {
                httpOnly: true,
                path: '/',
                sameSite: 'lax',
                secure: request.protocol === 'https',
            });
        }
    }
}
