/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import {
    CMS_PARAMETERS_METADATA,
    CmsContent,
    CmsContentOrTag,
    CmsElement,
    CmsException,
    CmsSlug,
    CmsTag,
} from '../src/decorators/cms.decorators';
import { ROUTING_HANDLER_METADATA, RoutingHandler } from '../src/decorators/routing-handler.decorator';
import { CmsParameterType } from '../src/enums/cms-parameter.enums';
import { BlogHandler, ErrorsHandler, ForbiddenHandler, PageHandler } from './support/handlers';

/**
 * What the decorators write: `@RoutingHandler()` on a class or on a method, and the CMS parameters of a method.
 */
describe('RoutingHandler', () => {
    it('writes its options on the class it decorates', () => {
        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, PageHandler)).toEqual({ route: 'page' });
        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, ForbiddenHandler)).toEqual({ route: 'error-403', errorCode: 403 });
        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, BlogHandler)).toBeUndefined();
    });

    it('writes its options on the method it decorates', () => {
        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, BlogHandler.prototype.show)).toEqual({ route: 'article' });
        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, ErrorsHandler.prototype.server))
            .toEqual({ route: 'error-5xx', errorCodesRange: [500, 599] });
        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, ErrorsHandler.prototype.teapot))
            .toEqual({ route: 'error-teapot', errorCode: 418, errorCodesRange: [400, 499] });
        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, PageHandler.prototype.handle)).toBeUndefined();
    });

    it('keeps a range as it is given: the registry is told what it is worth when the handlers are found', () => {
        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, BlogHandler.prototype.reversedRange))
            .toEqual({ route: 'reversed-range', errorCodesRange: [599, 500] });
    });

    it('is not inherited by a class that extends a decorated class', () => {
        @RoutingHandler({ route: 'parent', method: 'show' })
        class ParentHandler {
            show(): string {
                return 'parent';
            }
        }

        class ChildHandler extends ParentHandler {
        }

        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, ParentHandler)).toEqual({ route: 'parent', method: 'show' });
        expect(Reflect.getOwnMetadata(ROUTING_HANDLER_METADATA, ChildHandler)).toBeUndefined();
    });
});

describe('CMS parameter decorators', () => {
    it('write what each decorated parameter of a method is given, with its position', () => {
        class Handler {
            show(
                @CmsContent() first: unknown,
                @CmsTag() second: unknown,
                other: unknown,
                @CmsContentOrTag() fourth: unknown,
                @CmsSlug() fifth: unknown,
                @CmsElement() sixth: unknown,
                @CmsException() seventh: unknown,
            ): unknown[] {
                return [first, second, other, fourth, fifth, sixth, seventh];
            }

            plain(first: unknown): unknown {
                return first;
            }
        }

        const declared = Reflect.getMetadata(CMS_PARAMETERS_METADATA, Handler, 'show') as Array<{ index: number; type: CmsParameterType }>;

        expect([...declared].sort((first, second) => first.index - second.index)).toEqual([
            { index: 0, type: CmsParameterType.CONTENT },
            { index: 1, type: CmsParameterType.TAG },
            { index: 3, type: CmsParameterType.CONTENT_OR_TAG },
            { index: 4, type: CmsParameterType.SLUG },
            { index: 5, type: CmsParameterType.ELEMENT },
            { index: 6, type: CmsParameterType.EXCEPTION },
        ]);
        expect(Reflect.getMetadata(CMS_PARAMETERS_METADATA, Handler, 'plain')).toBeUndefined();
    });

    it('name the types as dcore reads them in the expects of a handler', () => {
        expect(Object.values(CmsParameterType).sort()).toEqual(['Content', 'Content|Tag', 'Element', 'Slug', 'Tag', 'Throwable']);
    });

    it('are read by a class that inherits the method, and replaced by a class that writes its own', () => {
        class ParentHandler {
            show(@CmsContent() content: unknown): unknown {
                return content;
            }
        }

        class InheritingHandler extends ParentHandler {
        }

        class OverridingHandler extends ParentHandler {
            override show(@CmsTag() tag: unknown): unknown {
                return tag;
            }
        }

        expect(Reflect.getMetadata(CMS_PARAMETERS_METADATA, InheritingHandler, 'show')).toEqual([{ index: 0, type: CmsParameterType.CONTENT }]);
        expect(Reflect.getMetadata(CMS_PARAMETERS_METADATA, OverridingHandler, 'show')).toEqual([{ index: 0, type: CmsParameterType.TAG }]);
        expect(Reflect.getMetadata(CMS_PARAMETERS_METADATA, ParentHandler, 'show')).toEqual([{ index: 0, type: CmsParameterType.CONTENT }]);
    });

    it('refuse a parameter of a constructor', () => {
        expect(() => {
            class Handler {
                constructor(@CmsContent() readonly content: unknown) {
                }
            }

            return Handler;
        }).toThrow('A CMS parameter (Content) is a parameter of a handler method, not of a constructor');
    });
});
