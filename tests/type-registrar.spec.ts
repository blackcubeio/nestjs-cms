/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import 'reflect-metadata';
import { afterEach, describe, expect, it } from '@jest/globals';
import { Models } from '@blackcube/dcore';
import { type INestApplicationContext, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TypeRegistrar } from '../src/services/type-registrar';
import { SsrModule } from '../src/ssr.module';
import { dbDescribe, useDcoreTables } from './support/dcore-tables';
import { BlogHandler, ErrorsHandler, ForbiddenHandler, PageHandler } from './support/handlers';
import { RecordingLogger } from './support/recording-logger';
import { useSeoFiles } from './support/seo-site';

/**
 * A type as the cases read it: its name, the route it carries, and what it allows.
 */
interface IWrittenType {
    name: string;
    handler: string | null;
    contentAllowed: boolean;
    tagAllowed: boolean;
}

@Module({
    imports: [
        SsrModule.forRoot({}),
    ],
    providers: [
        BlogHandler,
        ErrorsHandler,
        ForbiddenHandler,
        PageHandler,
    ],
})
class HandlersApplicationModule {
}

/**
 * What the handlers of `tests/support/handlers.ts` give on a base without a type: a type by route, named by the
 * route in words, that allows what the handler of the route asks for.
 */
const WRITTEN_TYPES: IWrittenType[] = [
    { name: 'article', handler: 'article', contentAllowed: true, tagAllowed: false },
    { name: 'empty range', handler: 'empty-range', contentAllowed: true, tagAllowed: true },
    { name: 'error 403', handler: 'error-403', contentAllowed: false, tagAllowed: true },
    { name: 'error 404', handler: 'error-404', contentAllowed: true, tagAllowed: true },
    { name: 'error 5xx', handler: 'error-5xx', contentAllowed: true, tagAllowed: false },
    { name: 'error code bad range', handler: 'error-code-bad-range', contentAllowed: true, tagAllowed: true },
    { name: 'error replaced', handler: 'error-replaced', contentAllowed: true, tagAllowed: false },
    { name: 'error single', handler: 'error-single', contentAllowed: true, tagAllowed: true },
    { name: 'error teapot', handler: 'error-teapot', contentAllowed: true, tagAllowed: true },
    { name: 'long range', handler: 'long-range', contentAllowed: true, tagAllowed: true },
    { name: 'page', handler: 'page', contentAllowed: true, tagAllowed: true },
    { name: 'plain', handler: 'plain', contentAllowed: true, tagAllowed: false },
    { name: 'replaced', handler: 'replaced', contentAllowed: true, tagAllowed: false },
    { name: 'reversed range', handler: 'reversed-range', contentAllowed: true, tagAllowed: false },
    { name: 'short range', handler: 'short-range', contentAllowed: false, tagAllowed: true },
    { name: 'tag', handler: 'tag', contentAllowed: true, tagAllowed: true },
];

async function readTypes(): Promise<IWrittenType[]> {
    const types: IWrittenType[] = [];

    for await (const record of Models.Type.query().each()) {
        const type = record as Models.Type;

        types.push({
            name: type.getName(),
            handler: type.getHandler(),
            contentAllowed: type.isContentAllowed(),
            tagAllowed: type.isTagAllowed(),
        });
    }

    return types.sort((first, second) => first.name.localeCompare(second.name));
}

async function writeType(written: IWrittenType): Promise<void> {
    const type = new Models.Type();

    type.setName(written.name);
    type.setHandler(written.handler);
    type.setContentAllowed(written.contentAllowed);
    type.setTagAllowed(written.tagAllowed);
    await type.save();
}

/**
 * The name of the type of a route, against what the PHP administration labels the route
 * (`Inflector::toWords()` of yiisoft/strings 2 on the route without its `-` and `_`, measured with PHP 8.5).
 */
describe('TypeRegistrar name', () => {
    let application: INestApplicationContext | null = null;

    afterEach(async () => {
        await application?.close();
        application = null;
    });

    it('names a type by its route in words, as the PHP administration labels the route', async () => {
        const logger = new RecordingLogger();

        application = await NestFactory.createApplicationContext(HandlersApplicationModule, { logger, abortOnError: false });

        const typeRegistrar = application.get(TypeRegistrar);
        const measured: Record<string, string> = {
            'article': 'article',
            'not-found': 'not found',
            'server_error': 'server error',
            'serverError': 'server error',
            'error-5xx': 'error 5xx',
            'HTMLPage': 'html page',
            'blog.post': 'blog post',
            'error-code-bad-range': 'error code bad range',
            'Été-indien': 'été indien',
        };

        expect(Object.fromEntries(Object.keys(measured).map((route) => [route, typeRegistrar.buildName(route)]))).toEqual(measured);
    });

    it('writes nothing without a configured dcore, and logs it', async () => {
        const logger = new RecordingLogger();

        application = await NestFactory.createApplicationContext(HandlersApplicationModule, { logger, abortOnError: false });

        expect(logger.warnings).toEqual(['Dcore is not configured: no type was written for the routes of the handlers']);
    });
});

/**
 * The types written when a real Nest application starts, on a real base.
 */
dbDescribe('TypeRegistrar', () => {
    let application: INestApplicationContext | null = null;

    useDcoreTables();
    useSeoFiles();

    async function startApplication(logger = new RecordingLogger()): Promise<void> {
        application = await NestFactory.createApplicationContext(HandlersApplicationModule, { logger, abortOnError: false });
    }

    afterEach(async () => {
        await application?.close();
        application = null;
    });

    it('writes a type for each route no type carries, that allows what the handler of the route asks for', async () => {
        await startApplication();

        expect(await readTypes()).toEqual(WRITTEN_TYPES);
    });

    it('leaves a type that carries a route as the administration wrote it', async () => {
        const kept: IWrittenType = { name: 'Blog post', handler: 'article', contentAllowed: false, tagAllowed: true };

        await writeType(kept);
        await startApplication();

        const types = await readTypes();

        expect(types.filter((type) => type.handler === 'article')).toEqual([kept]);
        expect(types.length).toBe(WRITTEN_TYPES.length);
    });

    it('writes no type under a name another type has, and logs it', async () => {
        const logger = new RecordingLogger();
        const other: IWrittenType = { name: 'error 404', handler: 'elsewhere', contentAllowed: true, tagAllowed: true };

        await writeType(other);
        await startApplication(logger);

        const types = await readTypes();

        expect(types.filter((type) => type.handler === 'error-404')).toEqual([]);
        expect(types.filter((type) => type.name === 'error 404')).toEqual([other]);
        expect(logger.warnings).toEqual(['Route "error-404": no type was written, a type named "error 404" carries another handler']);
    });

    it('writes nothing when the application starts again', async () => {
        await startApplication();
        await application?.close();
        await startApplication();

        expect(await readTypes()).toEqual(WRITTEN_TYPES);
    });
});
