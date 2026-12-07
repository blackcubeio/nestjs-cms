/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

/**
 * A language range of an `Accept-Language` header: its language tag, its weight in thousandths (`q=0.9` is 900) and
 * its place in the header.
 */
export interface IAcceptedLanguage {
    order: number;
    tag: string;
    weight: number;
}
