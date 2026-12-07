/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { phpLocaleAcceptFromHttp, phpLocaleGetPrimaryLanguage } from '@blackcube/php-js-toolkit';

/**
 * The language an `Accept-Language` header asks for, as the PHP reads it
 * (`Blackcube\Ssr\YiiLocaleManager::applyLocale()`):
 *
 *     $accept === '' ? '' : (string) Locale::getPrimaryLanguage(Locale::acceptFromHttp($accept) ?: '')
 *
 * The two functions of PHP are the ones of `@blackcube/php-js-toolkit`: the header is read and matched as the ICU of
 * PHP does it. When the header matches no locale, the language is the one of the locale by default — what
 * `Locale::getPrimaryLanguage('')` gives.
 */
export class AcceptLanguage {
    /**
     * @param header the header as Node gives it: one character for each byte received
     * @param defaultLocale the locale by default of PHP (`Locale::getDefault()`); the one of the environment when it
     *   is not given
     * @returns the language, an empty string for an empty header
     */
    static extractPrimaryLanguage(header: string, defaultLocale?: string): string {
        let language = '';

        if (header !== '') {
            const locale = phpLocaleAcceptFromHttp(Buffer.from(header, 'latin1'), defaultLocale);

            language = phpLocaleGetPrimaryLanguage(locale === false ? '' : locale, defaultLocale) ?? '';
        }

        return language;
    }
}
