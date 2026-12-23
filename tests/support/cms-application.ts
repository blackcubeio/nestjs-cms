/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { mkdir, mkdtemp } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Entities, Models } from '@blackcube/dcore';
import { Injectable, Module, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CmsModule } from '../../src/cms.module';
import { CmsContentOrTag } from '../../src/decorators/cms.decorators';
import { RoutingHandler } from '../../src/decorators/routing-handler.decorator';
import type { ICmsModuleOptions } from '../../src/interfaces/cms-module.interfaces';
import type { ISsrRequest } from '../../src/interfaces/ssr-request.interfaces';
import { CsrfService } from '../../src/services/csrf.service';
import { TABLE_PREFIX } from './dcore-tables';

/**
 * An answer of the application: its status, its headers by their lowercase name, and its body.
 */
export interface IGivenResponse {
    status: number;
    headers: Record<string, string>;
    body: string;
}

/**
 * What the page of the suite answers.
 */
export interface IGivenPage {
    name: string;
    method: string;
    protocol: string;
    token: string;
    readsEnvironment: boolean;
}

/**
 * The folders of a case: the stored files, the uploads and the cache of the derived images.
 */
export interface ISiteFolders {
    filesystemPath: string;
    temporaryPath: string;
    cachePath: string;
}

/**
 * The handler of the pages of the suite. It is given the services an application takes from `CmsModule` alone: the
 * CSRF token of the visitor, and the `ConfigService` of `@nestjs/config`.
 */
@Injectable()
export class PageHandler {
    constructor(
        protected readonly csrfService: CsrfService,
        protected readonly configService: ConfigService,
    ) {
    }

    @RoutingHandler({ route: 'page' })
    show(@Req() request: ISsrRequest, @CmsContentOrTag() element: Entities.Content | Entities.Tag): IGivenPage {
        return {
            name: element.getName() as string,
            method: request.method,
            protocol: request.protocol,
            token: this.csrfService.getMaskedToken(request),
            readsEnvironment: this.configService.get<string>('DB_URL') !== undefined,
        };
    }
}

@Module({
    providers: [
        PageHandler,
    ],
})
class SiteModule {
}

/**
 * The folders of a case, in a temporary folder.
 */
export async function createSiteFolders(): Promise<ISiteFolders> {
    const root = await mkdtemp(join(tmpdir(), 'node-nest-cms-'));
    const folders: ISiteFolders = {
        filesystemPath: join(root, 'fs'),
        temporaryPath: join(root, 'tmp'),
        cachePath: join(root, 'cache'),
    };

    for (const folder of Object.values(folders)) {
        await mkdir(folder);
    }

    return folders;
}

/**
 * A NestJS application that imports nothing but `CmsModule`, on the test database and the folders of the case,
 * listening on a free port. Nothing else is set on the application: what a page of the CMS needs is the module's.
 */
export async function createSiteApplication(folders: ISiteFolders, options: ICmsModuleOptions = {}): Promise<NestExpressApplication> {
    const application = await NestFactory.create<NestExpressApplication>(
        {
            module: SiteModule,
            imports: [
                CmsModule.forRoot({
                    databaseUrl: process.env.DB_URL as string,
                    tablePrefix: TABLE_PREFIX,
                    ...folders,
                    ...options,
                }),
            ],
        },
        { logger: false },
    );

    await application.listen(0, '127.0.0.1');

    return application;
}

/**
 * Write the page of the suite: an active content under the path `hello`, of the type the module wrote for the route
 * `page` when the application started.
 */
export async function writePage(): Promise<void> {
    const type = await Models.Type.query().andWhere({ handler: 'page' }).one() as Models.Type;
    const slug = new Models.Slug();

    slug.setHostId(1);
    slug.setPath('hello');
    slug.setActive(true);
    await slug.save();

    const content = new Models.Content();

    content.setName('Hello');
    content.setLanguageId('fr');
    content.setSlugId(slug.getId() as number);
    content.setTypeId(type.getId() as number);
    content.setActive(true);
    await content.save();
}

/**
 * Send a request to the application.
 */
export async function sendRequest(
    application: NestExpressApplication,
    method: string,
    path: string,
    headers: Record<string, string> = {},
    body = '',
): Promise<IGivenResponse> {
    const address = application.getHttpServer().address() as AddressInfo;

    return await new Promise<IGivenResponse>((resolve, reject) => {
        const sent = httpRequest({
            host: address.address,
            port: address.port,
            method,
            path,
            headers: {
                'Host': 'localhost',
                ...headers,
            },
        }, (answer) => {
            const chunks: Buffer[] = [];

            answer.on('data', (chunk: Buffer) => {
                chunks.push(chunk);
            });
            answer.on('end', () => {
                const given: Record<string, string> = {};

                for (const [name, value] of Object.entries(answer.headers)) {
                    given[name] = Array.isArray(value) === true ? (value as string[]).join(', ') : value as string;
                }

                resolve({ status: answer.statusCode ?? 0, headers: given, body: Buffer.concat(chunks).toString() });
            });
        });

        sent.on('error', reject);
        sent.end(body);
    });
}

/**
 * Send a form to the application.
 */
export async function sendForm(
    application: NestExpressApplication,
    path: string,
    fields: Record<string, string>,
    headers: Record<string, string> = {},
): Promise<IGivenResponse> {
    return await sendRequest(application, 'POST', path, {
        'Content-Type': 'application/x-www-form-urlencoded',
        ...headers,
    }, new URLSearchParams(fields).toString());
}
