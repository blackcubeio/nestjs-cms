/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import { afterEach, beforeAll, expect, it } from '@jest/globals';
import { ConnectionProvider } from '@blackcube/active-record';
import { Models } from '@blackcube/dcore';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { dbDescribe, fixture, TABLE_PREFIX, useDcoreTables } from './support/dcore-tables';
import { ErrorSiteModule, FailingModule } from './support/error-handlers';
import type { IMeasuredSsr } from './support/measured-ssr';
import { RecordingLogger } from './support/recording-logger';
import { buildSsrSite, useSeoFiles } from './support/seo-site';
import { createSiteApplication, sendRequest } from './support/site-application';

const JSON_TYPE = { 'Content-Type': 'application/json; charset=utf-8' };

/**
 * Give elements a type of their own, whose handler is the given route.
 */
async function giveType(route: string, elements: Models.Content[]): Promise<void> {
    const type = new Models.Type();

    type.setName(route);
    type.setHandler(route);
    await type.save();

    for (const element of elements) {
        await ConnectionProvider.get()
            .createCommand(`UPDATE \`${TABLE_PREFIX}contents\` SET \`typeId\` = :typeId WHERE \`id\` = :id`, { ':typeId': type.getId(), ':id': element.getId() })
            .execute();
    }
}

async function activateLanguage(id: string): Promise<void> {
    await ConnectionProvider.get()
        .createCommand(`UPDATE \`${TABLE_PREFIX}languages\` SET \`active\` = 1 WHERE \`id\` = :id`, { ':id': id })
        .execute();
}

/**
 * The error pages of the CMS (`YiiFallbackHandler`, `YiiThrowableResponseFactory`), by real HTTP requests. The first
 * case is the one of `YiiFallbackHandlerCest` and `YiiThrowableResponseFactoryCest`: without an error handler, the
 * framework answers.
 */
dbDescribe('CmsExceptionFilter', () => {
    let measured: IMeasuredSsr;
    let application: NestExpressApplication | null = null;

    useDcoreTables();

    const files = useSeoFiles();

    beforeAll(async () => {
        measured = await fixture<IMeasuredSsr>('php-ssr.json');
    });

    afterEach(async () => {
        if (application !== null) {
            await application.close();
            application = null;
        }
    });

    it('lets Nest answer a missing route and a thrown error without an error handler, or without an element for it', async () => {
        await buildSsrSite(files, measured);
        application = await createSiteApplication({}, files.root, FailingModule);

        const missing = await sendRequest(application, 'https://www.site.test/missing');
        const failure = await sendRequest(application, 'https://www.site.test/failure');

        await application.close();
        application = await createSiteApplication({}, files.root, ErrorSiteModule);

        const withoutElement = await sendRequest(application, 'https://www.site.test/missing');

        expect(missing).toEqual({ status: 404, headers: JSON_TYPE, body: '{"message":"Cannot GET /missing","error":"Not Found","statusCode":404}' });
        expect(failure).toEqual({ status: 500, headers: JSON_TYPE, body: '{"statusCode":500,"message":"Internal server error"}' });
        expect(withoutElement).toEqual(missing);
    });

    it('answers a missing route with the page of the CMS, in the language of the request, which it does not set', async () => {
        const site = await buildSsrSite(files, measured);

        await giveType('error-404', [site.contents.noSitemap, site.contents.contact]);
        await activateLanguage('en');
        application = await createSiteApplication({}, files.root, ErrorSiteModule);

        const french = await sendRequest(application, 'https://www.site.test/missing?x=1', { 'Accept-Language': 'fr' });
        const english = await sendRequest(application, 'https://www.site.test/missing', { 'Cookie': 'locale=en' });

        expect(french).toEqual({
            status: 404,
            headers: JSON_TYPE,
            body: JSON.stringify({
                page: 'No sitemap',
                message: 'Cannot GET /missing?x=1',
                locale: 'fr',
                xeo: ['fr', 'https://www.site.test/missing?x=1'],
                jsonLds: null,
                mdAlternateUrl: null,
            }),
        });
        expect(english).toEqual({
            status: 404,
            headers: JSON_TYPE,
            body: JSON.stringify({
                page: 'Contact',
                message: 'Cannot GET /missing',
                locale: 'en',
                xeo: ['en', 'https://www.site.test/missing'],
                jsonLds: null,
                mdAlternateUrl: null,
            }),
        });
    });

    it('answers a thrown error with the page of its status, and lets Nest answer a status without a handler', async () => {
        const site = await buildSsrSite(files, measured);

        await giveType('error-5xx', [site.contents.sitemapOff]);
        application = await createSiteApplication({}, files.root, ErrorSiteModule);

        const failure = await sendRequest(application, 'https://www.site.test/failure');
        const unavailable = await sendRequest(application, 'https://www.site.test/unavailable');
        const forbidden = await sendRequest(application, 'https://www.site.test/forbidden');

        expect(failure).toEqual({
            status: 500,
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Handler': 'error-5xx' },
            body: 'Sitemap off: Unexpected',
        });
        expect(unavailable).toEqual({
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Handler': 'error-5xx' },
            body: 'Sitemap off: Come back later',
        });
        expect(forbidden).toEqual({ status: 403, headers: JSON_TYPE, body: '{"message":"Forbidden","statusCode":403}' });
    });

    it('answers the error of a page of the CMS without what the routing wrote for the page', async () => {
        const site = await buildSsrSite(files, measured);

        await giveType('error-404', [site.contents.noSitemap]);
        await giveType('error-5xx', [site.contents.sitemapOff]);
        await giveType('failing-page', [site.contents.bare]);
        await giveType('tag-only', [site.contents.about]);
        application = await createSiteApplication({ xeo: true, mdAlternate: true }, files.root, ErrorSiteModule);

        const thrownByHandler = await sendRequest(application, 'https://www.site.test/bare');
        const thrownByRouting = await sendRequest(application, 'https://www.site.test/a-propos');

        expect(thrownByHandler).toEqual({
            status: 404,
            headers: { ...JSON_TYPE, 'Set-Cookie': 'locale=fr; Path=/; HttpOnly; Secure; SameSite=Lax' },
            body: JSON.stringify({
                page: 'No sitemap',
                message: 'Bare is gone',
                locale: 'fr',
                xeo: ['fr', 'https://www.site.test/bare'],
                jsonLds: null,
                mdAlternateUrl: null,
            }),
        });
        expect(thrownByRouting).toEqual({
            status: 500,
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Handler': 'error-5xx' },
            body: 'Sitemap off: Handler expects Tag but element is Content',
        });
    });

    it('lets Nest answer when the page of the CMS throws, and logs it', async () => {
        const site = await buildSsrSite(files, measured);
        const logger = new RecordingLogger();

        await giveType('error-418', [site.contents.slugOff]);
        application = await createSiteApplication({}, files.root, ErrorSiteModule, logger);

        const teapot = await sendRequest(application, 'https://www.site.test/teapot');

        expect(teapot).toEqual({
            status: 418,
            headers: JSON_TYPE,
            body: '{"message":"Short and stout","error":"I\'m a teapot","statusCode":418}',
        });
        expect(logger.errors).toEqual(['CMS error handler failed, default error page used instead']);
    });
});
