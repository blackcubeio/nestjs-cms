/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { Dcore, Models, QueryExpressions } from '@blackcube/dcore';
import { CacheFile, FileProvider } from '@blackcube/fileprovider';
import { Connection } from '@blackcube/query';
import { Injectable, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';

/**
 * Gives dcore what it works with when the application starts — the connection of the models, the files of the
 * contents and the cache of the derived images — and closes the connection when the application stops.
 */
@Injectable()
export class DcoreService implements OnModuleInit, OnApplicationShutdown {
    constructor(
        protected readonly connection: Connection,
        protected readonly fileProvider: FileProvider,
        protected readonly cacheFile: CacheFile,
    ) {
    }

    async onApplicationShutdown(): Promise<void> {
        Dcore.clear();
        await this.connection.close();
    }

    async onModuleInit(): Promise<void> {
        QueryExpressions.register(this.connection);
        Dcore.configure({
            connection: this.connection,
            fileProvider: this.fileProvider,
            cacheFile: this.cacheFile,
        });

        // A condition on an elastic model needs the schema of its table: read once, kept by the connection
        for (const model of [new Models.Content(), new Models.Tag(), new Models.Bloc(), new Models.GlobalXeo()]) {
            await model.readTableSchema();
        }
    }
}
