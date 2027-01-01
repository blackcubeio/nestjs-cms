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
import type { ISsrModuleOptions } from '../src/interfaces/ssr-module.interfaces';
import { dbDescribe, fixture, TABLE_PREFIX, useDcoreTables } from './support/dcore-tables';
import { countGraph, type IMeasuredResponse, type IMeasuredSsr } from './support/measured-ssr';
import { buildSsrSite, useSeoFiles } from './support/seo-site';
import { createSiteApplication, type IGivenResponse, sendRequest } from './support/site-application';
import { SiteHandler } from './support/site-handlers';

/**
 * The routings of the measure, as options of the module. The fifth one of the measure — Xeo without a JSON-LD
 * builder — does not exist here: the module always gives the builder of dcore. The measure is the one of
 * `PsrSsrRoutingMiddleware`, which leaves the language of a request to the application: `locale` is off.
 */
const MEASURED_OPTIONS: Record<string, ISsrModuleOptions> = {
    full: { excludedPrefixes: ['admin/'], xeo: true, mdAlternate: true, locale: false },
    bare: { locale: false },
    xeoOnly: { xeo: true, jsonLdTransformer: countGraph, locale: false },
    mdOnly: { mdAlternate: true, locale: false },
};

const MEASURED_HEADERS = ['Content-Type', 'Link', 'Location', 'Vary'];

/**
 * An answer of the application with the headers the measure names only.
 */
function describeGiven(given: IGivenResponse): IGivenResponse {
    return {
        status: given.status,
        headers: Object.fromEntries(Object.entries(given.headers).filter(([name]) => MEASURED_HEADERS.includes(name) === true)),
        body: given.body,
    };
}

/**
 * A measured answer. One value is not the one of the PHP: for the tag `news`, the handler of the measure — a
 * parameter typed `Content|Tag` — was given an empty `Content` (`["Content",null]`): `yiisoft/injector` takes the
 * first type of a union it can build before it looks for the second one among the arguments. The handler is given
 * the resolved `Tag` here.
 */
function describeMeasured(response: IMeasuredResponse): IGivenResponse {
    return {
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: response.body.replace('{"element":["Content",null],', '{"element":["Tag","News"],'),
    };
}

/**
 * Give an element a type of its own, whose handler is the given route.
 */
async function giveHandler(element: Models.Content, route: string): Promise<void> {
    const type = new Models.Type();

    type.setName(route);
    type.setHandler(route);
    await type.save();
    await ConnectionProvider.get()
        .createCommand(`UPDATE \`${TABLE_PREFIX}contents\` SET \`typeId\` = :typeId WHERE \`id\` = :id`, { ':typeId': type.getId(), ':id': element.getId() })
        .execute();
}

/**
 * The routing middleware in a NestJS application, by real HTTP requests, against the answers of
 * `PsrSsrRoutingMiddleware` of the PHP for the same base and the same URL (`php-ssr.json`): status, headers, body.
 */
dbDescribe('SsrRoutingMiddleware', () => {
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

    it.each(Object.keys(MEASURED_OPTIONS))('answers every request as the PHP answers it, routing %s', async (routing) => {
        await buildSsrSite(files, measured);
        application = await createSiteApplication(MEASURED_OPTIONS[routing], files.root);

        const given: Record<string, IGivenResponse> = {};
        const expected: Record<string, IGivenResponse> = {};

        for (const [request, response] of Object.entries(measured.process[routing])) {
            given[request] = describeGiven(await sendRequest(
                application,
                response.url,
                response.locale === null ? {} : { 'X-Test-Locale': response.locale },
            ));
            expected[request] = describeMeasured(response);
        }

        expect(Object.keys(given).length).toBe(routing === 'full' ? 34 : 3);
        expect(given).toEqual(expected);
    });

    it('lets an excluded prefix and a path without a slug go on to the rest of the application, in the scope of the request', async () => {
        await buildSsrSite(files, measured);
        application = await createSiteApplication(MEASURED_OPTIONS.full, files.root);

        const excluded = await sendRequest(application, 'https://www.site.test/admin/robots.txt');
        const missing = await sendRequest(application, 'https://www.site.test/missing?x=1');

        expect(excluded).toEqual({ status: 404, headers: { 'X-Scope': 'open' }, body: 'next' });
        expect(missing).toEqual({ status: 404, headers: { 'X-Scope': 'open' }, body: 'next' });
    });

    it('reads the special paths of the options', async () => {
        await buildSsrSite(files, measured);
        application = await createSiteApplication({ specialPaths: { 'robots': 'bots.txt', 'md-suffix': '.markdown' } }, files.root);

        const robots = await sendRequest(application, 'https://www.site.test/bots.txt');
        const formerRobots = await sendRequest(application, 'https://www.site.test/robots.txt');
        const markdown = await sendRequest(application, 'http://www.site.test/about.markdown');

        expect(describeGiven(robots)).toEqual(describeMeasured(measured.process.full.robots));
        expect(formerRobots.body).toBe('next');
        expect(describeGiven(markdown)).toEqual(describeMeasured(measured.process.full.mdAboutEn));
    });

    it('answers the value a handler returns, the view it names, and leaves the answer to a handler that takes the response', async () => {
        const site = await buildSsrSite(files, measured);

        await giveHandler(site.contents.about, 'value');
        await giveHandler(site.contents.aboutEn, 'rendered');
        await giveHandler(site.contents.bare, 'passthrough');
        application = await createSiteApplication(MEASURED_OPTIONS.full, files.root);

        const value = await sendRequest(application, 'https://www.site.test/a-propos?x=1');
        const rendered = await sendRequest(application, 'http://www.site.test/about');
        const passthrough = await sendRequest(application, 'https://www.site.test/bare');

        expect(value).toEqual({
            status: 203,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Link': '<https://www.site.test/a-propos.md>; rel="alternate"; type="text/markdown"',
                'Vary': 'Accept',
                'X-Handler': 'value',
            },
            body: '{"content":"À propos","slug":"a-propos","element":"Element","x":"1"}',
        });
        expect(rendered).toEqual({
            status: 200,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Link': '<http://www.site.test/about.md>; rel="alternate"; type="text/markdown"',
                'Vary': 'Accept',
            },
            body: '<h1>About</h1><a href="http://www.site.test/about.md">md</a>',
        });
        expect(passthrough).toEqual({
            status: 200,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Link': '<https://www.site.test/bare.md>; rel="alternate"; type="text/markdown"',
                'Vary': 'Accept',
                'X-Handler': 'passthrough',
            },
            body: 'Bare',
        });
    });

    it('answers the markdown version of a page when the Accept header asks for it', async () => {
        const site = await buildSsrSite(files, measured);

        await giveHandler(site.contents.about, 'value');
        await giveHandler(site.contents.aboutEn, 'rendered');
        await giveHandler(site.contents.bare, 'passthrough');
        application = await createSiteApplication(MEASURED_OPTIONS.full, files.root);

        const asked = { Accept: 'text/markdown, text/html;q=0.9' };
        const markdown = await sendRequest(application, 'http://www.site.test/about.md');
        const rendered = await sendRequest(application, 'http://www.site.test/about', asked);
        const value = await sendRequest(application, 'https://www.site.test/a-propos?x=1', asked);
        const passthrough = await sendRequest(application, 'https://www.site.test/bare', asked);
        const html = await sendRequest(application, 'http://www.site.test/about', { Accept: 'text/html, text/markdown;q=0.9' });

        expect(describeGiven(markdown)).toEqual(describeMeasured(measured.process.full.mdAboutEn));
        expect(rendered).toEqual({
            status: 200,
            headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Vary': 'Accept' },
            body: markdown.body,
        });
        expect(value).toEqual({
            status: 200,
            headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Vary': 'Accept' },
            body: measured.process.full.mdAbout.body,
        });
        expect(passthrough).toEqual({
            status: 200,
            headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Vary': 'Accept' },
            body: (await sendRequest(application, 'https://www.site.test/bare.md')).body,
        });
        expect(html).toEqual({
            status: 200,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Link': '<http://www.site.test/about.md>; rel="alternate"; type="text/markdown"',
                'Vary': 'Accept',
            },
            body: '<h1>About</h1><a href="http://www.site.test/about.md">md</a>',
        });
    });

    it('answers the redirection of a handler and the answer of a handler that answers itself, whatever the Accept header', async () => {
        const site = await buildSsrSite(files, measured);

        await giveHandler(site.contents.about, 'redirected');
        application = await createSiteApplication(MEASURED_OPTIONS.full, files.root);

        for (const headers of [{}, { Accept: 'text/markdown' }]) {
            const redirected = await sendRequest(application, 'https://www.site.test/a-propos', headers);
            const answeredItself = await sendRequest(application, 'https://www.site.test/bare', headers);
            const slugRedirect = await sendRequest(application, 'https://www.site.test/old-page', headers);
            const robots = await sendRequest(application, 'https://www.site.test/robots.txt', headers);

            expect(redirected).toEqual({
                status: 302,
                headers: {
                    'Content-Type': 'text/html; charset=utf-8',
                    'Link': '<https://www.site.test/a-propos.md>; rel="alternate"; type="text/markdown"',
                    'Location': '/about',
                },
                body: 'À propos',
            });
            expect(describeGiven(answeredItself)).toEqual(describeMeasured(measured.process.full.bare));
            expect(describeGiven(slugRedirect)).toEqual(describeMeasured(measured.process.full.redirect));
            expect(describeGiven(robots)).toEqual(describeMeasured(measured.process.full.robots));
        }
    });

    it('lets Nest answer a refused guard and an element its handler does not expect, without the Link header', async () => {
        const site = await buildSsrSite(files, measured);

        await giveHandler(site.contents.about, 'guarded');
        await giveHandler(site.contents.bare, 'tag-only');
        application = await createSiteApplication(MEASURED_OPTIONS.full, files.root);

        const guarded = await sendRequest(application, 'https://www.site.test/a-propos');
        const refused = await sendRequest(application, 'https://www.site.test/bare');

        expect(guarded).toEqual({
            status: 403,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: '{"message":"Forbidden resource","error":"Forbidden","statusCode":403}',
        });
        expect(refused).toEqual({
            status: 500,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: '{"statusCode":500,"message":"Internal server error"}',
        });
    });

    it('gives two requests at the same time a memory of dcore each', async () => {
        const site = await buildSsrSite(files, measured);

        await giveHandler(site.contents.about, 'memory');
        application = await createSiteApplication(MEASURED_OPTIONS.bare, files.root);

        const answers = await Promise.all([
            sendRequest(application, 'https://www.site.test/a-propos?id=first'),
            sendRequest(application, 'https://www.site.test/a-propos?id=second'),
        ]);
        const memories = application.get(SiteHandler, { strict: false }).memories;

        expect(answers.map((answer) => answer.body)).toEqual(['memory', 'memory']);
        expect([...memories].sort()).toEqual([['first', 'first'], ['second', 'second']]);
    });
});
