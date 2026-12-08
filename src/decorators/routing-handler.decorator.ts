/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { SetMetadata } from '@nestjs/common';
import type { IRoutingHandlerOptions } from '../interfaces/routing-handler.interfaces';

/**
 * The metadata key of `@RoutingHandler()`: on the method that answers, or on the class.
 */
export const ROUTING_HANDLER_METADATA = 'blackcube:ssr:routing-handler';

/**
 * Marks a method, or a class, as the handler of an SSR route (`Blackcube\Ssr\Attributes\RoutingHandler`). It
 * handles both normal routes and error routes.
 *
 * Normal route: `@RoutingHandler({ route: 'blog.show' })`
 * Error exact:  `@RoutingHandler({ route: 'error.404', errorCode: 404 })`
 * Error range:  `@RoutingHandler({ route: 'error.5xx', errorCodesRange: [500, 599] })`
 *
 * On a class, the method that answers is `method`, `handle` when absent:
 * `@RoutingHandler({ route: 'page', method: 'show' })`.
 *
 * The handler is found when its class is a provider of a module of the application.
 */
export function RoutingHandler(options: IRoutingHandlerOptions): ClassDecorator & MethodDecorator {
    return SetMetadata<string, IRoutingHandlerOptions>(ROUTING_HANDLER_METADATA, options);
}
