/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { beforeAll, describe, expect, it } from '@jest/globals';
import { AcceptLanguage } from '../src/helpers/accept-language';
import { fixture } from './support/dcore-tables';

interface IMeasuredAcceptLanguage {
    php: string;
    icu: string;
    default: string;
    values: Array<[string, string | null, string]>;
}

/**
 * A header as Node gives it: one character for each of the bytes the PHP was given.
 */
function received(header: string): string {
    return Buffer.from(header, 'utf8').toString('latin1');
}

/**
 * `php-accept-language.json` holds, for 178 `Accept-Language` headers, the locale `Locale::acceptFromHttp()` gave
 * in PHP 8.2 on ICU 78.3 (`null` for `false`) and the language `YiiLocaleManager::applyLocale()` reads from it, on a
 * machine whose locale is `default`.
 */
describe('AcceptLanguage', () => {
    let measured: IMeasuredAcceptLanguage;

    beforeAll(async () => {
        measured = await fixture<IMeasuredAcceptLanguage>('php-accept-language.json');
    });

    it('gives the language the PHP reads, for every measured header', () => {
        const differing = measured.values
            .map(([header, , language]) => [header, language, AcceptLanguage.extractPrimaryLanguage(received(header), measured.default)])
            .filter(([, language, extracted]) => language !== extracted);

        expect(measured.values.length).toBe(178);
        expect(differing).toEqual([]);
    });

    it('brings a language ICU has no locale for to a close one, as the PHP does', () => {
        expect(AcceptLanguage.extractPrimaryLanguage('la', measured.default)).toBe('it');
        expect(AcceptLanguage.extractPrimaryLanguage('ht', measured.default)).toBe('fr');
        expect(AcceptLanguage.extractPrimaryLanguage('sh', measured.default)).toBe('bs');
    });

    it('gives the language of the locale by default when a header matches nothing', () => {
        const defaultLanguage = new Intl.Locale(new Intl.DateTimeFormat().resolvedOptions().locale).language;

        expect(AcceptLanguage.extractPrimaryLanguage('*')).toBe(defaultLanguage);
        expect(AcceptLanguage.extractPrimaryLanguage('fr;q=1.5')).toBe(defaultLanguage);
        expect(AcceptLanguage.extractPrimaryLanguage('*', 'pt_BR')).toBe('pt');
        expect(AcceptLanguage.extractPrimaryLanguage('')).toBe('');
    });
});
