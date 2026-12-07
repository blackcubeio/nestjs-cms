/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { type LoggerService, Module, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Response } from 'express';
import type { ISsrModuleOptions } from '../../src/interfaces/ssr-module.interfaces';
import type { ISsrRequest } from '../../src/interfaces/ssr-request.interfaces';
import { SsrModule } from '../../src/ssr.module';
import { DenyGuard, NextController, SiteHandler } from './site-handlers';

/**
 * An answer of the application, in the form of the measure: the headers are the ones the PHP answers name —
 * `Content-Type`, `Link`, `Location`, `Vary` — and the ones the handlers of the suite write.
 */
export interface IGivenResponse {
    status: number;
    headers: Record<string, string>;
    body: string;
}

const READ_HEADERS = ['Content-Type', 'Link', 'Location', 'Set-Cookie', 'Vary', 'X-Handler', 'X-Locale', 'X-Scope'];

@Module({
    controllers: [
        NextController,
    ],
    providers: [
        DenyGuard,
        SiteHandler,
    ],
})
class SiteModule {
}

/**
 * A NestJS application on the site of the measure, listening on a free port: `SsrModule` with the given options, the
 * handlers of the suite, and a controller that answers what the routing lets through.
 *
 * The application trusts its proxy, as one behind a proxy does: the scheme of a request is `X-Forwarded-Proto`. The
 * language of a request is the header `X-Test-Locale`, written on the request before the routing — the measure of
 * the PHP writes the attribute `locale` the same way. A view is a `.tpl` file of `viewsPath`.
 */
export async function createSiteApplication(
    options: ISsrModuleOptions,
    viewsPath: string,
    siteModule: Type = SiteModule,
    logger: LoggerService | false = false,
): Promise<NestExpressApplication> {
    const application = await NestFactory.create<NestExpressApplication>(
        { module: siteModule, imports: [SsrModule.forRoot(options)] },
        { logger },
    );

    await writeFile(join(viewsPath, 'page.tpl'), '');
    application.engine('tpl', (_path: string, values: object, callback: (error: Error | null, rendered: string) => void) => {
        const view = values as { title: string; mdAlternateUrl?: string };

        callback(null, `<h1>${view.title}</h1><a href="${view.mdAlternateUrl ?? ''}">md</a>`);
    });
    application.setBaseViewsDir(viewsPath);
    application.setViewEngine('tpl');
    application.set('trust proxy', true);
    application.use((request: ISsrRequest, _response: Response, next: NextFunction) => {
        const locale = request.headers['x-test-locale'];

        if (typeof locale === 'string') {
            request.locale = locale;
        }

        next();
    });
    await application.listen(0, '127.0.0.1');

    return application;
}

/**
 * Send a GET request for a URL of the measure to the application: its host is the `Host` header, its scheme
 * `X-Forwarded-Proto`, its path and its query string are sent as written.
 */
export async function sendRequest(
    application: NestExpressApplication,
    url: string,
    headers: Record<string, string> = {},
): Promise<IGivenResponse> {
    const parsed = new URL(url);
    const address = application.getHttpServer().address() as AddressInfo;

    return await new Promise<IGivenResponse>((resolve, reject) => {
        const sent = httpRequest({
            host: address.address,
            port: address.port,
            method: 'GET',
            path: `${parsed.pathname}${parsed.search}`,
            headers: {
                'Host': parsed.host,
                'X-Forwarded-Proto': parsed.protocol.replace(':', ''),
                ...headers,
            },
        }, (answer) => {
            const chunks: Buffer[] = [];

            answer.on('data', (chunk: Buffer) => {
                chunks.push(chunk);
            });
            answer.on('end', () => {
                const given: Record<string, string> = {};

                for (const name of READ_HEADERS) {
                    const value = answer.headers[name.toLowerCase()];

                    if (value !== undefined) {
                        given[name] = Array.isArray(value) === true ? (value as string[]).join(', ') : value as string;
                    }
                }

                resolve({ status: answer.statusCode ?? 0, headers: given, body: Buffer.concat(chunks).toString() });
            });
        });

        sent.on('error', reject);
        sent.end();
    });
}
