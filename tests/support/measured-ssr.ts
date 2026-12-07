/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { Xeo } from '@blackcube/dcore';
import type { IJsonLdTransformer, IRequestUri } from '@blackcube/ssr';
import type { IMeasuredFiles } from './seo-site';

/**
 * A tag as the PHP gave it: its key, its attributes in the order they are written, and what `yiisoft/html` renders
 * of it — for a script, what it holds.
 */
export type IMeasuredTag = [string, Array<[string, string | null]>, string];

/**
 * What a `XeoInjection` of the PHP gave.
 */
export interface IMeasuredInjection {
    meta: IMeasuredTag[];
    links: IMeasuredTag[];
    layout: Record<string, string>;
    scripts: IMeasuredTag[];
}

/**
 * A Xeo as the measure describes it.
 */
export interface IMeasuredXeo {
    language: string | null;
    alternates: Array<[string, string]>;
    canonicalLink: string | null;
    title: string | null;
    description: string | null;
    image: string | null;
    noIndex: boolean | null;
    noFollow: boolean | null;
    keywords: string | null;
    jsonLds: unknown;
    twitter: string | null;
    og: string | null;
}

/**
 * What the handler of the route `page` was given by `PsrSsrRoutingMiddleware`, written as the body of its answer:
 * the attributes of the request. `jsonLds` is the JSON of the attribute, written without escaping slashes nor
 * Unicode; an attribute the middleware did not set is `null`.
 */
export interface IMeasuredPage {
    element: [string, string | null];
    xeo: IMeasuredXeo | null;
    ogUrl: string | null;
    jsonLds: string | null;
    mdAlternateUrl: string | null;
    locale: string | null;
}

/**
 * An answer of `PsrSsrRoutingMiddleware`: `next` with the status 404 is the answer of the next handler.
 */
export interface IMeasuredResponse {
    url: string;
    locale: string | null;
    status: number;
    headers: Array<[string, string]>;
    body: string;
}

/**
 * What the PHP gave (`php-ssr.json`) on the site `buildSsrSite()` writes, with blackcube/ssr on blackcube/dcore:
 * the tags of `XeoInjection`, the answers of `PsrSsrRoutingMiddleware` set up five ways (`full`: excluded prefix
 * `admin/`, Xeo and markdown alternate; `bare`: nothing; `xeoOnly`: Xeo with the transformer; `mdOnly`; `noBuilder`:
 * Xeo and markdown alternate without a JSON-LD builder), and `Quill`.
 */
export interface IMeasuredSsr extends IMeasuredFiles {
    languages: string[];
    acceptLanguage: Array<[string, string]>;
    requestUrls: Record<string, string>;
    injection: Record<string, IMeasuredInjection>;
    process: Record<string, Record<string, IMeasuredResponse>>;
    quill: Array<[string | null, string, string, string, string, string, string, string]>;
}

/**
 * What a binding reads of the URI of a request, as PSR-7 gives it: the host without the port, the path as written.
 */
export function requestUri(url: string): IRequestUri {
    const parsed = new URL(url);

    return {
        scheme: parsed.protocol.replace(':', ''),
        host: parsed.hostname,
        path: parsed.pathname,
    };
}

/**
 * The transformer of the measure: each JSON-LD object becomes its context and the size of its graph.
 */
export const countGraph: IJsonLdTransformer = (jsonLds) => jsonLds.map((jsonLd) => ({
    '@context': jsonLd['@context'],
    'count': (jsonLd['@graph'] as unknown[]).length,
}));

/**
 * A Xeo as the measure describes it.
 */
export function describeXeo(xeo: Xeo | null): IMeasuredXeo | null {
    let described: IMeasuredXeo | null = null;

    if (xeo !== null) {
        described = {
            language: xeo.language,
            alternates: xeo.alternates.map((alternate) => [alternate.language, alternate.link.getHref()]),
            canonicalLink: xeo.canonicalLink === null ? null : xeo.canonicalLink.getHref(),
            title: xeo.title,
            description: xeo.description,
            image: xeo.image,
            noIndex: xeo.noIndex,
            noFollow: xeo.noFollow,
            keywords: xeo.keywords,
            jsonLds: xeo.jsonLds,
            twitter: xeo.twitter === null ? null : xeo.twitter.type,
            og: xeo.og === null ? null : xeo.og.type,
        };
    }

    return described;
}
