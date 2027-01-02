/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { Dcore, Entities, type HandlerDescriptor, HandlerDescriptorFactory, type IHandlerData, JsonLdBuilder, Xeo } from '@blackcube/dcore';
import { AbstractSsrRouting, type IRequestUri, Locale } from '@blackcube/ssr';
import { Inject, Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { LlmFullHandler } from './handlers/llm-full.handler';
import { LlmHandler } from './handlers/llm.handler';
import { MdHandler } from './handlers/md.handler';
import { RedirectHandler } from './handlers/redirect.handler';
import { RobotsHandler } from './handlers/robots.handler';
import { SitemapHandler } from './handlers/sitemap.handler';
import { RequestUri } from './helpers/request-uri';
import type { ISsrModuleOptions } from './interfaces/ssr-module.interfaces';
import type { ISsrRequest } from './interfaces/ssr-request.interfaces';
import { HandlerDispatcher } from './services/handler-dispatcher';
import { HandlerExplorer } from './services/handler-explorer';
import { LocaleManager } from './services/locale-manager';
import { SSR_MODULE_OPTIONS } from './ssr.module-definition';

/**
 * The routing middleware of a NestJS application (`Blackcube\Ssr\PsrSsrRoutingMiddleware`,
 * `YiiSsrRoutingMiddleware`): it finds the handler of a request — a special route, a redirect or an element of the
 * CMS — writes the SEO data of the page on the request and calls the handler. A request no handler answers goes on
 * to the rest of the application.
 *
 * The language of the request is its `locale`: the kept one or the one of the browser before the route is resolved,
 * then the one of the resolved Content or Tag, kept for the next requests (`LocaleManager`). It is absent when no
 * language is set.
 *
 * The whole request runs in a scope of dcore (`Dcore.scope()`): what dcore reads once for a request is kept until
 * the request ends, the rest of the application included, and is not shared with another request.
 */
@Injectable()
export class SsrRoutingMiddleware extends AbstractSsrRouting implements NestMiddleware {
    protected readonly localeEnabled: boolean;

    constructor(
        handlerDescriptorFactory: HandlerDescriptorFactory,
        jsonLdBuilder: JsonLdBuilder,
        @Inject(SSR_MODULE_OPTIONS) options: ISsrModuleOptions,
        protected readonly handlerDispatcher: HandlerDispatcher,
        handlerExplorer: HandlerExplorer,
        protected readonly locale: Locale,
        protected readonly localeManager: LocaleManager,
    ) {
        super(handlerDescriptorFactory, jsonLdBuilder);

        this.localeEnabled = options.locale !== false;
        this.excludedPrefixes = options.excludedPrefixes ?? [];
        this.xeoEnabled = options.xeo === true;
        this.jsonLdTransformer = options.jsonLdTransformer ?? null;
        this.mdAlternateEnabled = options.mdAlternate === true;
        this.specialPaths = { ...this.specialPaths, ...options.specialPaths };

        for (const handlerClass of [SitemapHandler, RobotsHandler, LlmHandler, LlmFullHandler, MdHandler, RedirectHandler]) {
            handlerExplorer.register(handlerClass);
        }
    }

    /**
     * Write the SEO data of an error page on the request and in the `locals` of the response: the Xeo of the first
     * Content or Tag its handler is given, without JSON-LD (`YiiFallbackHandler`, `YiiThrowableResponseFactory`:
     * `new XeoInjection($element, $request)`).
     */
    async prepareErrorDispatch(request: ISsrRequest, response: Response, data: IHandlerData): Promise<void> {
        const element = (Object.values(data) as unknown[])
            .find((value) => value instanceof Entities.Content === true || value instanceof Entities.Tag === true) as Entities.Content | Entities.Tag | undefined;
        const xeo = element === undefined ? null : await Xeo.from(element);

        if (xeo !== null) {
            this.expandXeoLinks(xeo, RequestUri.from(request).host);

            const ogUrl = xeo.canonicalLink !== null ? xeo.canonicalLink.getHref() : RequestUri.toUrl(request);

            request.xeo = xeo;
            request.ogUrl = ogUrl;
            response.locals.xeo = xeo;
            response.locals.ogUrl = ogUrl;
        }
    }

    /**
     * Take back what was written for the page of a request, when an error is answered in its place: its SEO data,
     * and the `Link` header of its markdown version — the PHP adds it to the answer of the handler only.
     */
    resetDispatch(request: ISsrRequest, response: Response): void {
        if (request.mdAlternateUrl !== undefined) {
            const link = this.formatMdAlternateLink(request.mdAlternateUrl);
            const links = [response.getHeader('Link') ?? []].flat().map(String).filter((value) => value !== link);

            if (links.length === 0) {
                response.removeHeader('Link');
            } else {
                response.setHeader('Link', links);
            }
        }

        for (const name of ['xeo', 'ogUrl', 'jsonLds', 'mdAlternateUrl'] as const) {
            delete request[name];
            delete response.locals[name];
        }
    }

    async use(request: ISsrRequest, response: Response, next: NextFunction): Promise<void> {
        await Dcore.scope(async () => {
            await this.process(request, response, next);
        });
    }

    protected formatMdAlternateLink(mdAlternateUrl: string): string {
        return `<${mdAlternateUrl}>; rel="alternate"; type="text/markdown"`;
    }

    protected getHandlerMap(): Record<string, string> {
        return {
            'sitemap': SitemapHandler.name,
            'robots': RobotsHandler.name,
            'llms': LlmHandler.name,
            'llms-full': LlmFullHandler.name,
            'md': MdHandler.name,
            'redirect': RedirectHandler.name,
        };
    }

    /**
     * Write the SEO data of a resolved page on the request, under the names of the PHP, and in the `locals` of the
     * response for the views: `xeo` and `ogUrl` when the page has a Xeo, `jsonLds` when there are some,
     * `mdAlternateUrl` when the page has a markdown version.
     *
     * @param path the path of the request without its leading slash
     * @returns the URL of the markdown version of the page, `null` when it has none
     */
    protected async prepareDispatch(
        request: ISsrRequest,
        response: Response,
        slugId: number | null,
        uri: IRequestUri,
        path: string,
    ): Promise<string | null> {
        let mdAlternateUrl: string | null = null;

        if (slugId !== null) {
            const xeoData = await this.buildXeoData(slugId, uri.scheme, uri.host, path, RequestUri.toUrl(request));

            if (xeoData.xeo !== null && xeoData.ogUrl !== null) {
                request.xeo = xeoData.xeo;
                request.ogUrl = xeoData.ogUrl;
                response.locals.xeo = xeoData.xeo;
                response.locals.ogUrl = xeoData.ogUrl;
            }

            if (xeoData.jsonLds.length > 0) {
                request.jsonLds = xeoData.jsonLds;
                response.locals.jsonLds = xeoData.jsonLds;
            }

            if (xeoData.mdAlternateUrl !== null) {
                request.mdAlternateUrl = xeoData.mdAlternateUrl;
                response.locals.mdAlternateUrl = xeoData.mdAlternateUrl;
                mdAlternateUrl = xeoData.mdAlternateUrl;
            }
        }

        return mdAlternateUrl;
    }

    /**
     * One request (`PsrSsrRoutingMiddleware::process()`). The language is read before the route is resolved
     * (`YiiSsrRoutingMiddleware::prepareRequest()`), and the one of the resolved Content or Tag is set before the
     * SEO data are built (`prepareLanguage()`), unless its Type carries `noLanguage`: the language read first stays. The `Link` header of the markdown version is written before the
     * handler answers; `CmsExceptionFilter` takes it back when an error is answered (`resetDispatch()`).
     *
     * The page of a Content or of a Tag answers its markdown version when the `Accept` header asks for it
     * (`negotiatedMarkdownHandler()`): its handler is called first, and a redirection it answers is what the caller
     * receives. Otherwise the document of `{path}.md` is written in place of what the handler left to write, without
     * the headers it set, and the answer carries `Vary: Accept`. A handler that answers itself (`@Res()`) has already
     * answered: nothing is changed to its answer.
     */
    protected async process(request: ISsrRequest, response: Response, next: NextFunction): Promise<void> {
        if (this.localeEnabled === true) {
            await this.localeManager.applyLocale(request);
        }

        const uri = RequestUri.from(request);
        const path = uri.path.replace(/^\/+/, '');
        const descriptor = await this.findHandler(uri.host, path);

        if (descriptor === null) {
            next();
        } else {
            const data = await descriptor.getData();
            const slugId = this.extractSlugId(data);
            const languageId = this.locale.extractLanguageId(data);

            if (this.localeEnabled === true && descriptor.isNoLanguage() === false && languageId !== null) {
                await this.localeManager.set(request, response, languageId);
            }

            const mdAlternateUrl = await this.prepareDispatch(request, response, slugId, uri, path);

            if (mdAlternateUrl !== null) {
                response.append('Link', this.formatMdAlternateLink(mdAlternateUrl));
            }

            const headerNames = response.getHeaderNames();
            const answer = await this.handlerDispatcher.call(descriptor, data, request, response, next);

            if (answer !== null) {
                const isRedirect = answer.statusCode >= 300 && answer.statusCode < 400;
                const negotiated = slugId !== null && isRedirect === false;
                const markdownDescriptor = negotiated === true ? this.negotiatedMarkdownHandler(path, request.headers.accept ?? '') : null;

                if (markdownDescriptor !== null) {
                    for (const name of response.getHeaderNames()) {
                        if (headerNames.includes(name) === false) {
                            response.removeHeader(name);
                        }
                    }

                    this.resetDispatch(request, response);
                }

                if (negotiated === true) {
                    response.append('Vary', 'Accept');
                }

                if (markdownDescriptor !== null) {
                    await this.handlerDispatcher.dispatch(markdownDescriptor, await markdownDescriptor.getData(), request, response, next);
                } else {
                    await this.handlerDispatcher.write(answer, response);
                }
            }
        }
    }
}
