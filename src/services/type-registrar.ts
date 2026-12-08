/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { Dcore, Models } from '@blackcube/dcore';
import { SsrRouteProvider } from '@blackcube/ssr';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { CmsParameterType } from '../enums/cms-parameter.enums';

/**
 * Writes a `Type` for each route of the registry no type carries yet, when the application starts: the handlers of
 * the application are then known to the administration, which lists the types and gives them their blocs.
 *
 * A type that carries a route is never changed here, and no type is ever deleted here: its name, what it allows and
 * its blocs belong to the administration. The PHP writes no type: its administration reads the routes of the PHP
 * handlers by itself.
 */
@Injectable()
export class TypeRegistrar implements OnApplicationBootstrap {
    protected readonly logger = new Logger(TypeRegistrar.name);

    constructor(
        protected readonly routeProvider: SsrRouteProvider,
    ) {
    }

    /**
     * The name of the type written for a route: the route in words, as the administration labels a route
     * (`Blackcube\Dboard\Services\ViewInjection::setSsrRoutes()`, `Yiisoft\Strings\Inflector::toWords()`).
     */
    buildName(route: string): string {
        return route
            .replace(/(?<!\p{Lu})(\p{Lu})|(\p{Lu})(?=\p{Ll})/gu, ' $&')
            .replace(/[-_.]/g, ' ')
            .trim()
            .toLowerCase();
    }

    /**
     * Without a configured dcore the models have no connection: nothing is written, and it is logged.
     */
    async onApplicationBootstrap(): Promise<void> {
        if (Dcore.isConfigured() === true) {
            for (const route of this.routeProvider.getAvailableRoutes()) {
                await this.register(route);
            }
        } else {
            this.logger.warn('Dcore is not configured: no type was written for the routes of the handlers');
        }
    }

    /**
     * Write the type of a route no type carries. A name another type already has is left to it: nothing is written,
     * and it is logged.
     */
    async register(route: string): Promise<void> {
        const carried = await Models.Type.query().andWhere({ handler: route }).exists();

        if (carried === false) {
            const name = this.buildName(route);
            const named = await Models.Type.query().andWhere({ name }).exists();

            if (named === true) {
                this.logger.warn(`Route "${route}": no type was written, a type named "${name}" carries another handler`);
            } else {
                await this.create(route, name);
            }
        }
    }

    /**
     * A type allows the contents, the tags, or both, as the handler of its route asks for a `Content`, a `Tag`, or
     * either of them. A handler that asks for none of them allows both, as the table does by default.
     *
     * Two applications that start together write the same type: the second one is refused by the unique name, and
     * finds the route carried.
     */
    protected async create(route: string, name: string): Promise<void> {
        const info = this.routeProvider.getHandlerInfo(route) ?? this.routeProvider.getErrorHandlerInfoByRoute(route);
        const expects = info?.expects ?? [];
        const either = expects.includes(CmsParameterType.CONTENT_OR_TAG) === true || expects.includes(CmsParameterType.ELEMENT) === true;
        const content = either === true || expects.includes(CmsParameterType.CONTENT) === true;
        const tag = either === true || expects.includes(CmsParameterType.TAG) === true;
        const type = new Models.Type();

        type.setName(name);
        type.setHandler(route);
        type.setContentAllowed(content === true || tag === false);
        type.setTagAllowed(tag === true || content === false);

        const transaction = await Dcore.connection().beginTransaction();

        try {
            await type.save();
            await transaction.commit();
            this.logger.log(`Route "${route}": type "${name}" written`);
        } catch (error: unknown) {
            await transaction.rollBack();

            const carried = await Models.Type.query().andWhere({ handler: route }).exists();

            if (carried === false) {
                const message = error instanceof Error ? error.message : String(error);

                this.logger.error(`Route "${route}": type "${name}" not written: ${message}`);
                throw error;
            }
        }
    }
}
