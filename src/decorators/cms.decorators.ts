/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import { CmsParameterType } from '../enums/cms-parameter.enums';
import type { ICmsParameter } from '../interfaces/routing-handler.interfaces';

/**
 * The metadata key of the CMS parameters of a handler method: on the class, by method name.
 */
export const CMS_PARAMETERS_METADATA = 'blackcube:ssr:cms-parameters';

/**
 * A parameter decorator that says what a parameter of a handler method is given.
 *
 * The PHP reads it from the type of the parameter; the types of the parameters do not exist at runtime here.
 *
 * @throws Error when the decorator is on a parameter of a constructor
 */
function createCmsDecorator(type: CmsParameterType): () => ParameterDecorator {
    return () => (target: object, method: string | symbol | undefined, index: number): void => {
        if (method === undefined) {
            throw new Error(`A CMS parameter (${type}) is a parameter of a handler method, not of a constructor`);
        }

        const declared = Reflect.getOwnMetadata(CMS_PARAMETERS_METADATA, target.constructor, method) as ICmsParameter[] | undefined;

        Reflect.defineMetadata(CMS_PARAMETERS_METADATA, [...(declared ?? []), { index, type }], target.constructor, method);
    };
}

/**
 * The resolved `Content`. The handler is refused a `Tag`.
 */
export const CmsContent = createCmsDecorator(CmsParameterType.CONTENT);

/**
 * The resolved element, a `Content` or a `Tag`.
 */
export const CmsContentOrTag = createCmsDecorator(CmsParameterType.CONTENT_OR_TAG);

/**
 * The `Element` of the resolved `Content` or `Tag`.
 */
export const CmsElement = createCmsDecorator(CmsParameterType.ELEMENT);

/**
 * The error an error handler answers. It is read on error handlers only.
 */
export const CmsException = createCmsDecorator(CmsParameterType.EXCEPTION);

/**
 * The `Slug` of the resolved element.
 */
export const CmsSlug = createCmsDecorator(CmsParameterType.SLUG);

/**
 * The resolved `Tag`. The handler is refused a `Content`.
 */
export const CmsTag = createCmsDecorator(CmsParameterType.TAG);
