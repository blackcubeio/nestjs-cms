/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import { Element, Entities, type IHandlerData } from '@blackcube/dcore';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { CmsParameterType } from '../enums/cms-parameter.enums';
import type { ICmsParameter } from '../interfaces/routing-handler.interfaces';
import type { ISsrRequest } from '../interfaces/ssr-request.interfaces';

/**
 * The metadata key of the CMS parameters of a handler method: on the class, by method name.
 */
export const CMS_PARAMETERS_METADATA = 'blackcube:ssr:cms-parameters';

/**
 * Whether a value given to a handler is what a CMS parameter of that type takes.
 */
function isCmsValue(type: CmsParameterType, value: unknown): boolean {
    let matches = false;

    switch (type) {
        case CmsParameterType.CONTENT:
            matches = value instanceof Entities.Content;
            break;

        case CmsParameterType.CONTENT_OR_TAG:
            matches = value instanceof Entities.Content || value instanceof Entities.Tag;
            break;

        case CmsParameterType.ELEMENT:
            matches = value instanceof Element;
            break;

        case CmsParameterType.EXCEPTION:
            matches = value instanceof Error;
            break;

        case CmsParameterType.SLUG:
            matches = value instanceof Entities.Slug;
            break;

        case CmsParameterType.TAG:
            matches = value instanceof Entities.Tag;
            break;
    }

    return matches;
}

/**
 * The value a CMS parameter takes among what the handler is given: the first one of its type, as the injector of
 * the PHP gives an argument by the type of the parameter. `null` when there is none — an element without a slug.
 */
function extractCmsValue(type: CmsParameterType, data: IHandlerData | undefined): unknown {
    let found: unknown = null;

    for (const value of Object.values(data ?? []) as unknown[]) {
        if (found === null && isCmsValue(type, value) === true) {
            found = value;
        }
    }

    return found;
}

/**
 * A parameter decorator that says what a parameter of a handler method is given, and gives it when the handler is
 * called: the value is read from what the routing middleware wrote on the request (`handlerData`).
 *
 * The PHP reads it from the type of the parameter; the types of the parameters do not exist at runtime here.
 *
 * @throws Error when the decorator is on a parameter of a constructor
 */
function createCmsDecorator(type: CmsParameterType): () => ParameterDecorator {
    const decorator = createParamDecorator(
        (_data: unknown, context: ExecutionContext): unknown => extractCmsValue(type, context.switchToHttp().getRequest<ISsrRequest>().handlerData),
    );

    return () => (target: object, method: string | symbol | undefined, index: number): void => {
        if (method === undefined) {
            throw new Error(`A CMS parameter (${type}) is a parameter of a handler method, not of a constructor`);
        }

        const declared = Reflect.getOwnMetadata(CMS_PARAMETERS_METADATA, target.constructor, method) as ICmsParameter[] | undefined;

        Reflect.defineMetadata(CMS_PARAMETERS_METADATA, [...(declared ?? []), { index, type }], target.constructor, method);
        decorator()(target, method, index);
    };
}

/**
 * The page itself when it is a `Content` (`Entities.Content`): for a route that serves contents only. On a page
 * that is a `Tag` the request fails: `Handler expects Content but element is Tag`.
 */
export const CmsContent = createCmsDecorator(CmsParameterType.CONTENT);

/**
 * The page itself, a `Content` or a `Tag` (`Entities.Content | Entities.Tag`): for a route that serves both. It is
 * the same object as the one `@CmsContent()` or `@CmsTag()` gives, without their refusal.
 */
export const CmsContentOrTag = createCmsDecorator(CmsParameterType.CONTENT_OR_TAG);

/**
 * The reference of the page, not the page (`Element` of `@blackcube/dcore`): its kind (`getType()`), its id
 * (`getId()`), its route (`toRoute()`, `dcore-c-12`), and the page itself by `await getModel()`. For a handler that
 * needs the route of the page rather than its data.
 */
export const CmsElement = createCmsDecorator(CmsParameterType.ELEMENT);

/**
 * The error an error handler answers. It is read on error handlers only.
 */
export const CmsException = createCmsDecorator(CmsParameterType.EXCEPTION);

/**
 * The `Slug` of the page (`Entities.Slug`): its host and its path. `null` when the page has no slug.
 */
export const CmsSlug = createCmsDecorator(CmsParameterType.SLUG);

/**
 * The page itself when it is a `Tag` (`Entities.Tag`): for a route that serves tags only. On a page that is a
 * `Content` the request fails: `Handler expects Tag but element is Content`.
 */
export const CmsTag = createCmsDecorator(CmsParameterType.TAG);
