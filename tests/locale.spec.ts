/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import { afterEach, beforeAll, expect, it } from '@jest/globals';
import { ConnectionProvider } from '@blackcube/active-record';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { dbDescribe, fixture, TABLE_PREFIX, useDcoreTables } from './support/dcore-tables';
import type { IMeasuredSsr } from './support/measured-ssr';
import { buildSsrSite, useSeoFiles } from './support/seo-site';
import { createSiteApplication, type IGivenResponse, sendRequest } from './support/site-application';

/**
 * Make a language of the site an active one. The site of the measure handles `fr` only.
 */
async function activateLanguage(id: string): Promise<void> {
    await ConnectionProvider.get()
        .createCommand(`UPDATE \`${TABLE_PREFIX}languages\` SET \`active\` = 1 WHERE \`id\` = :id`, { ':id': id })
        .execute();
}

/**
 * Make every type of the site leave the language of its elements out of the request.
 */
async function leaveLanguageOut(): Promise<void> {
    await ConnectionProvider.get()
        .createCommand(`UPDATE \`${TABLE_PREFIX}types\` SET \`noLanguage\` = 1`)
        .execute();
}

/**
 * The language the handler of a page was given, `null` when the request had none.
 */
function readLocale(page: IGivenResponse): string | null {
    return (JSON.parse(page.body) as { locale: string | null }).locale;
}

/**
 * The language of a request (`YiiLocaleManager`, `YiiSsrRoutingMiddleware`), by real HTTP requests: the cookie
 * `locale`, `Accept-Language`, the language of the resolved page.
 */
dbDescribe('LocaleManager', () => {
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

    it('reads the language of the cookie when the site handles it, else the one of Accept-Language, else none', async () => {
        await buildSsrSite(files, measured);
        application = await createSiteApplication({}, files.root);

        const url = 'https://www.site.test/missing';
        const given = {
            nothing: await sendRequest(application, url),
            browser: await sendRequest(application, url, { 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8' }),
            unhandledBrowser: await sendRequest(application, url, { 'Accept-Language': 'en-US,en;q=0.9' }),
            kept: await sendRequest(application, url, { 'Cookie': 'theme=dark; locale=fr', 'Accept-Language': 'en-US' }),
            unhandledKept: await sendRequest(application, url, { 'Cookie': 'locale=en', 'Accept-Language': 'fr' }),
            neither: await sendRequest(application, url, { 'Cookie': 'locale=en', 'Accept-Language': 'de' }),
        };

        expect(given).toEqual({
            nothing: { status: 404, headers: { 'X-Scope': 'open' }, body: 'next' },
            browser: { status: 404, headers: { 'X-Locale': 'fr', 'X-Scope': 'open' }, body: 'next' },
            unhandledBrowser: { status: 404, headers: { 'X-Scope': 'open' }, body: 'next' },
            kept: { status: 404, headers: { 'X-Locale': 'fr', 'X-Scope': 'open' }, body: 'next' },
            unhandledKept: { status: 404, headers: { 'X-Locale': 'fr', 'X-Scope': 'open' }, body: 'next' },
            neither: { status: 404, headers: { 'X-Scope': 'open' }, body: 'next' },
        });
    });

    it('sets the language of a resolved page and keeps it in the cookie for the next requests', async () => {
        await buildSsrSite(files, measured);
        await activateLanguage('en');
        application = await createSiteApplication({}, files.root);

        const page = await sendRequest(application, 'http://www.site.test/about', { 'Accept-Language': 'fr' });
        const next = await sendRequest(application, 'http://www.site.test/missing', { 'Cookie': 'locale=en', 'Accept-Language': 'fr' });
        const securePage = await sendRequest(application, 'https://www.site.test/a-propos', { 'Cookie': 'locale=en' });

        expect(readLocale(page)).toBe('en');
        expect(page.headers['Set-Cookie']).toBe('locale=en; Path=/; HttpOnly; SameSite=Lax');
        expect(next.headers).toEqual({ 'X-Locale': 'en', 'X-Scope': 'open' });
        expect(readLocale(securePage)).toBe('fr');
        expect(securePage.headers['Set-Cookie']).toBe('locale=fr; Path=/; HttpOnly; Secure; SameSite=Lax');
    });

    it('leaves the language of the request on a page whose type carries noLanguage', async () => {
        await buildSsrSite(files, measured);
        await activateLanguage('en');
        await leaveLanguageOut();
        application = await createSiteApplication({}, files.root);

        const browser = await sendRequest(application, 'http://www.site.test/about', { 'Accept-Language': 'fr' });
        const kept = await sendRequest(application, 'https://www.site.test/a-propos', { 'Cookie': 'locale=en' });
        const nothing = await sendRequest(application, 'http://www.site.test/about');

        expect(readLocale(browser)).toBe('fr');
        expect(browser.headers['Set-Cookie']).toBeUndefined();
        expect(readLocale(kept)).toBe('en');
        expect(kept.headers['Set-Cookie']).toBeUndefined();
        expect(readLocale(nothing)).toBeNull();
        expect(nothing.headers['Set-Cookie']).toBeUndefined();
    });

    it('leaves the language of the request when the site does not handle the one of the page', async () => {
        await buildSsrSite(files, measured);
        application = await createSiteApplication({}, files.root);

        const browser = await sendRequest(application, 'http://www.site.test/about', { 'Accept-Language': 'fr' });
        const nothing = await sendRequest(application, 'http://www.site.test/about');

        expect(readLocale(browser)).toBe('fr');
        expect(browser.headers['Set-Cookie']).toBeUndefined();
        expect(readLocale(nothing)).toBeNull();
        expect(nothing.headers['Set-Cookie']).toBeUndefined();
    });

    it('gives the language of the request to the special routes', async () => {
        await buildSsrSite(files, measured);
        await activateLanguage('en');
        application = await createSiteApplication({}, files.root);

        const french = await sendRequest(application, measured.process.full.llmsFr.url, { 'Accept-Language': 'fr-FR,fr;q=0.9' });
        const english = await sendRequest(application, measured.process.full.llmsEn.url, { 'Cookie': 'locale=en' });

        expect(french.body).toBe(measured.process.full.llmsFr.body);
        expect(french.headers['Set-Cookie']).toBeUndefined();
        expect(english.body).toBe(measured.process.full.llmsEn.body);
    });

    it('takes the default language of the module when the request asks for none the site handles', async () => {
        await buildSsrSite(files, measured);
        await activateLanguage('en');
        application = await createSiteApplication({ defaultLocale: 'en' }, files.root);

        const url = measured.process.full.llmsEn.url;
        const nothing = await sendRequest(application, url);
        const unhandled = await sendRequest(application, url, { 'Accept-Language': 'de' });
        const french = await sendRequest(application, measured.process.full.llmsFr.url, { 'Accept-Language': 'fr' });
        const missing = await sendRequest(application, 'http://www.site.test/missing', { 'Accept-Language': 'de' });

        expect(nothing.body).toBe(measured.process.full.llmsEn.body);
        expect(nothing.headers['Set-Cookie']).toBeUndefined();
        expect(unhandled.body).toBe(measured.process.full.llmsEn.body);
        expect(french.body).toBe(measured.process.full.llmsFr.body);
        expect(missing.headers['X-Locale']).toBe('en');
    });

    it('leaves the language to the application when the option is off', async () => {
        await buildSsrSite(files, measured);
        application = await createSiteApplication({ locale: false }, files.root);

        const page = await sendRequest(application, 'https://www.site.test/a-propos', { 'Cookie': 'locale=fr', 'Accept-Language': 'fr' });
        const applicationPage = await sendRequest(application, 'https://www.site.test/a-propos', { 'X-Test-Locale': 'de' });

        expect(readLocale(page)).toBeNull();
        expect(page.headers['Set-Cookie']).toBeUndefined();
        expect(readLocale(applicationPage)).toBe('de');
    });
});
