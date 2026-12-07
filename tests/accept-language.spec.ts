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

/** What stands for the language of the default locale: the measure and the suite may run on different machines. */
const NO_MATCH = '-';

/**
 * The measured headers that are not given the language of the PHP. Each names a language ICU has no locale for:
 * the `LocaleMatcher` of ICU, which `Locale::acceptFromHttp()` runs, brings it to a close language — `tlh` to `en`,
 * `la` to `it`, `sh` to `bs`, `ht` and `co` to `fr`, `wuu` to `zh`. Node does not expose that matching: such a
 * language matches nothing here.
 */
const BROUGHT_TOGETHER_BY_ICU = ['tlh', 'i-klingon', 'tlh-US', 'tlh,*', 'la', 'sh', 'tlh,xx', 'ht', 'co', 'wuu'];

/**
 * `php-accept-language.json` holds, for 178 `Accept-Language` headers, the locale `Locale::acceptFromHttp()` gave
 * in PHP 8.2 on ICU 78.3 (`null` for `false`).
 */
describe('AcceptLanguage', () => {
    let measured: IMeasuredAcceptLanguage;

    beforeAll(async () => {
        measured = await fixture<IMeasuredAcceptLanguage>('php-accept-language.json');
    });

    it('gives the language of the locale the PHP accepts, for every measured header', () => {
        const differing: string[] = [];

        for (const [header, accepted] of measured.values) {
            let expected = '';

            if (header !== '') {
                expected = accepted === null ? NO_MATCH : accepted.split('_')[0];
            }

            if (AcceptLanguage.extractPrimaryLanguage(header, NO_MATCH) !== expected) {
                differing.push(header);
            }
        }

        expect(measured.values.length).toBe(178);
        expect(differing).toEqual(BROUGHT_TOGETHER_BY_ICU);
    });

    it('gives the language of the default locale of the machine when a header matches nothing', () => {
        const defaultLanguage = new Intl.Locale(new Intl.DateTimeFormat().resolvedOptions().locale).language;

        expect(AcceptLanguage.extractPrimaryLanguage('*')).toBe(defaultLanguage);
        expect(AcceptLanguage.extractPrimaryLanguage('fr;q=1.5')).toBe(defaultLanguage);
        expect(AcceptLanguage.extractPrimaryLanguage('')).toBe('');
    });
});
