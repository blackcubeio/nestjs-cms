/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import { afterEach, beforeEach, expect, it } from '@jest/globals';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Dcore, Models } from '@blackcube/dcore';
import { Connection } from '@blackcube/query';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { dbDescribe, useDcoreTables } from './support/dcore-tables';
import {
    createSiteApplication,
    createSiteFolders,
    type IGivenPage,
    type IGivenResponse,
    type ISiteFolders,
    sendForm,
    sendRequest,
    writePage,
} from './support/cms-application';

/**
 * A real Nest application that imports nothing but `CmsModule`, on a real base.
 */
dbDescribe('CmsModule', () => {
    let application: NestExpressApplication;
    let folders: ISiteFolders;

    useDcoreTables();

    beforeEach(async () => {
        folders = await createSiteFolders();
        application = await createSiteApplication(folders);
        await writePage();
    });

    afterEach(async () => {
        await application.close();
        await rm(dirname(folders.cachePath), { recursive: true, force: true });
    });

    /**
     * The CSRF cookie among the cookies an answer gives — the routing of the pages gives the one of the language.
     */
    function readCookie(given: IGivenResponse): string {
        return /csrf=[A-Za-z0-9_-]{32}/.exec(given.headers['set-cookie'] ?? '')?.[0] ?? '';
    }

    /**
     * The token of a visitor: the cookie a first page gives, and the masked token that page writes.
     */
    async function readToken(): Promise<{ cookie: string; token: string }> {
        const given = await sendRequest(application, 'GET', '/hello');

        return {
            cookie: readCookie(given),
            token: (JSON.parse(given.body) as IGivenPage).token,
        };
    }

    it('answers a page of the CMS, of the type it wrote for the route of its handler', async () => {
        const given = await sendRequest(application, 'GET', '/hello');
        const page = JSON.parse(given.body) as IGivenPage;
        const type = await Models.Type.query().andWhere({ handler: 'page' }).one() as Models.Type;

        expect(given.status).toBe(200);
        expect(page.name).toBe('Hello');
        expect(page.readsEnvironment).toBe(true);
        expect(type.getName()).toBe('page');
    });

    it('opens a page at the hour of the time zone it is given', async () => {
        const connection = application.get(Connection);
        const statuses: number[] = [];

        await connection.createCommand('UPDATE {{%contents}} SET [[dateStart]] = UTC_TIMESTAMP() + INTERVAL 1 HOUR').execute();

        // Tokyo is nine hours ahead of UTC all year, New York four or five behind
        for (const timezone of ['+00:00', 'Asia/Tokyo', 'America/New_York']) {
            await application.close();
            application = await createSiteApplication(folders, { timezone });
            statuses.push((await sendRequest(application, 'GET', '/hello')).status);
        }

        expect(statuses).toEqual([404, 200, 404]);
    });

    it('keeps the time zone of the database server when it is given none', async () => {
        const zones = await application.get(Connection).createCommand('SELECT @@session.time_zone = @@global.time_zone').queryScalar();

        expect(zones).toBe(1);
    });

    it('trusts the proxy of the application: the scheme of a request is the one the visitor asked', async () => {
        const plain = JSON.parse((await sendRequest(application, 'GET', '/hello')).body) as IGivenPage;
        const secure = JSON.parse((await sendRequest(application, 'GET', '/hello', { 'X-Forwarded-Proto': 'https' })).body) as IGivenPage;

        expect([plain.protocol, secure.protocol]).toEqual(['http', 'https']);
    });

    it('serves the cache of the derived images, and leaves its paths to it', async () => {
        await mkdir(join(folders.cachePath, 'a'));
        await writeFile(join(folders.cachePath, 'a', 'picture.txt'), 'derived');

        const served = await sendRequest(application, 'GET', '/cache/a/picture.txt');
        const missing = await sendRequest(application, 'GET', '/cache/a/missing.txt');

        expect([served.status, served.body]).toEqual([200, 'derived']);
        expect(missing.status).toBe(404);
    });

    it('serves the cache under the URL it is given', async () => {
        await application.close();
        application = await createSiteApplication(folders, { cacheUrl: '/derived' });
        await writeFile(join(folders.cachePath, 'picture.txt'), 'derived');

        const served = await sendRequest(application, 'GET', '/derived/picture.txt');
        const former = await sendRequest(application, 'GET', '/cache/picture.txt');

        expect([served.status, served.body]).toEqual([200, 'derived']);
        expect(former.status).toBe(404);
    });

    it('gives a visitor a CSRF token: a cookie the scripts do not read, and a masked token that changes each time', async () => {
        const first = await sendRequest(application, 'GET', '/hello');
        const second = await sendRequest(application, 'GET', '/hello', { Cookie: readCookie(first) });
        const firstToken = (JSON.parse(first.body) as IGivenPage).token;
        const secondToken = (JSON.parse(second.body) as IGivenPage).token;

        expect(first.headers['set-cookie']).toMatch(/csrf=[A-Za-z0-9_-]{32}; Path=\/; HttpOnly; SameSite=Lax$/);
        expect(second.headers['set-cookie'] ?? '').not.toContain('csrf=');
        expect(firstToken).toMatch(/^[A-Za-z0-9_-]{86}==$/);
        expect(secondToken).not.toBe(firstToken);
    });

    it('lets in a request that carries the token of its visitor, in its body or in its header', async () => {
        const { cookie, token } = await readToken();
        const byField = await sendForm(application, '/hello', { _csrf: token }, { Cookie: cookie });
        const byHeader = await sendForm(application, '/hello', {}, { 'Cookie': cookie, 'X-CSRF-Token': token });

        expect([byField.status, (JSON.parse(byField.body) as IGivenPage).method]).toEqual([200, 'POST']);
        expect([byHeader.status, (JSON.parse(byHeader.body) as IGivenPage).method]).toEqual([200, 'POST']);
    });

    it('refuses a request that changes something without the token of its visitor', async () => {
        const { cookie, token } = await readToken();
        const other = await readToken();
        const statuses = {
            withoutToken: (await sendForm(application, '/hello', {}, { Cookie: cookie })).status,
            withoutCookie: (await sendForm(application, '/hello', { _csrf: token })).status,
            tokenOfAnother: (await sendForm(application, '/hello', { _csrf: other.token }, { Cookie: cookie })).status,
            unmasked: (await sendForm(application, '/hello', { _csrf: cookie.replace('csrf=', '') }, { Cookie: cookie })).status,
            oddLength: (await sendForm(application, '/hello', { _csrf: 'YWJj' }, { Cookie: cookie })).status,
            byDelete: (await sendRequest(application, 'DELETE', '/hello', { Cookie: cookie })).status,
        };

        expect(statuses).toEqual({
            withoutToken: 422,
            withoutCookie: 422,
            tokenOfAnother: 422,
            unmasked: 422,
            oddLength: 422,
            byDelete: 422,
        });
    });

    it('leaves dcore without a connection when the application stops', async () => {
        expect(Dcore.isConfigured()).toBe(true);

        await application.close();

        expect(Dcore.isConfigured()).toBe(false);

        application = await createSiteApplication(folders);
    });
});
