/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { IAcceptedLanguage } from '../interfaces/accept-language.interfaces';

/**
 * The language an `Accept-Language` header asks for, as the PHP reads it
 * (`Blackcube\Ssr\YiiLocaleManager::applyLocale()`):
 *
 *     (string) Locale::getPrimaryLanguage(Locale::acceptFromHttp($accept) ?: '')
 *
 * The header is read as ICU reads it (`LocalePriorityList`): language ranges with an optional weight, the heaviest
 * first, in the order of the header for the same weight; a range of weight 0 and `*` are left out; a malformed
 * header gives no range at all. The language is the one of the first range the ICU of Node has a locale for. When
 * there is none, it is the language of the default locale of the machine — what `Locale::getPrimaryLanguage('')`
 * gives.
 *
 * ICU also matches a language it has no locale for with a close one (`la` with `it`, `ht` with `fr`): Node does not
 * expose that matching, such a range is left out here.
 */
export class AcceptLanguage {
    /** A language range and its weight: `fr-FR`, `fr ; q=0.9`. A weight is 0 or 1, with an optional fraction. */
    protected static readonly RANGE_PATTERN = /^ *([^ ,;]+) *(?:; *q *= *([01])(?:\.([0-9]*))?)? *$/;

    /**
     * @param defaultLanguage the language given when the header matches nothing; the one of the default locale of
     *   the machine when it is not given
     * @returns the language, an empty string for an empty header
     */
    static extractPrimaryLanguage(header: string, defaultLanguage: string | null = null): string {
        let language = '';

        if (header !== '') {
            const supported = Intl.DateTimeFormat.supportedLocalesOf(this.parse(header), { localeMatcher: 'lookup' });

            language = supported.length > 0
                ? new Intl.Locale(supported[0]).language
                : defaultLanguage ?? this.getDefaultLanguage();
        }

        return language;
    }

    /**
     * A language range as a language tag: `en_US` is `en-US`, a keyword and a charset are dropped (`fr@currency=EUR`,
     * `fr.UTF-8`), and what follows the last subtag that reads as a tag is dropped. `null` when nothing reads as a
     * tag.
     */
    protected static canonicalize(range: string): string | null {
        const subtags = range.split(/[@.]/)[0].split(/[-_]/);
        const kept = subtags.filter((subtag, position) => position === 0 || subtag !== '');
        let canonical: string | null = null;

        if (kept[0] === '') {
            kept[0] = 'und';
        }

        while (canonical === null && kept.length > 0) {
            try {
                canonical = Intl.getCanonicalLocales(kept.join('-'))[0] ?? null;
            } catch (error: unknown) {
                if (error instanceof RangeError === false) {
                    throw error;
                }
            }

            kept.pop();
        }

        if (canonical !== null && canonical !== 'und' && new Intl.Locale(canonical).language === 'und') {
            canonical = new Intl.Locale(canonical).maximize().toString();
        }

        return canonical;
    }

    protected static getDefaultLanguage(): string {
        return new Intl.Locale(new Intl.DateTimeFormat().resolvedOptions().locale).language;
    }

    /**
     * The language tags of a header, the heaviest first. A malformed header gives none.
     */
    protected static parse(header: string): string[] {
        let accepted: IAcceptedLanguage[] = [];
        let malformed = false;
        let order = 0;

        for (const field of header.split(',')) {
            const range = this.RANGE_PATTERN.exec(field);

            if (field.replaceAll(' ', '') !== '') {
                const fraction = range?.[3] ?? '';
                const weight = Number(range?.[2] ?? '1') * 1000
                    + Number(`${fraction}000`.substring(0, 3))
                    + (Number(fraction.substring(3, 4)) >= 5 ? 1 : 0);

                if (range === null || weight > 1000) {
                    malformed = true;
                } else if (range[1] !== '*') {
                    const tag = this.canonicalize(range[1]);

                    if (tag !== null) {
                        accepted = accepted.filter((language) => language.tag !== tag);

                        if (weight > 0) {
                            accepted.push({ tag, weight, order });
                            order++;
                        }
                    }
                }
            }
        }

        return malformed === true
            ? []
            : accepted
                .sort((first, second) => second.weight - first.weight || first.order - second.order)
                .map((language) => language.tag);
    }
}
