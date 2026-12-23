/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

/**
 * What a parameter of a handler is given, under the names `@blackcube/dcore` reads in the `expects` of a handler.
 */
export enum CmsParameterType {
    CONTENT = 'Content',
    CONTENT_OR_TAG = 'Content|Tag',
    ELEMENT = 'Element',
    EXCEPTION = 'Throwable',
    SLUG = 'Slug',
    TAG = 'Tag',
}
