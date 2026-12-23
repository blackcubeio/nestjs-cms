/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { IConfigErrorHandler, IConfigHandler, IJsonLdTransformer, ISpecialPaths } from '@blackcube/ssr';

/**
 * The configuration of the module.
 *
 * `configHandlers` and `configErrorHandlers` name handlers by route: for the same route they replace a decorated
 * handler. `excludedPrefixes` are the paths the CMS leaves alone. `xeo` builds the SEO data of a page, and
 * `jsonLdTransformer` receives its JSON-LD objects and returns the ones to use. `mdAlternate` gives the URL of the
 * markdown version of a page. `specialPaths` changes the paths of the special routes: a missing key keeps its
 * default. `defaultLocale` is the language of a request that asks for none the site handles. `locale` set to `false`
 * leaves the language of a request to the application: the routing reads neither the cookie `locale` nor
 * `Accept-Language`, gives no default and does not write the language of a resolved page.
 */
export interface ISsrModuleOptions {
    configErrorHandlers?: Record<string, IConfigErrorHandler | IConfigHandler>;
    configHandlers?: Record<string, IConfigHandler>;
    defaultLocale?: string | null;
    excludedPrefixes?: string[];
    jsonLdTransformer?: IJsonLdTransformer | null;
    locale?: boolean;
    mdAlternate?: boolean;
    specialPaths?: Partial<ISpecialPaths>;
    xeo?: boolean;
}
