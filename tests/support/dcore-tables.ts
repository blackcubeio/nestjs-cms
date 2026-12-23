/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConnectionProvider } from '@blackcube/active-record';
import { QueryExpressions } from '@blackcube/dcore';
import { Connection, type Param } from '@blackcube/query';

const fixturesPath = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

/**
 * A table of dcore as the migrations of the PHP create it: its statement, and the rows the migrations write in it.
 */
interface IMeasuredTable {
    name: string;
    create: string;
    rows: Array<Record<string, string | null>>;
}

/**
 * What the PHP gave for the tables of dcore (`php-tables.json`, the measure of `@blackcube/dcore`): the migrations
 * were played with a table prefix, and each table was described by the server.
 */
interface IMeasuredTables {
    prefix: string;
    tables: IMeasuredTable[];
}

/**
 * The prefix of the tables of the suite: `{{%slugs}}` is `nodeNestCms_slugs`, beside the tables the test base holds
 * and that the suite leaves alone.
 */
export const TABLE_PREFIX = 'nodeNestCms_';

/**
 * Whether the suite has a test database: `DB_URL`, read from `.env` (see `.env.example`).
 */
export const hasDatabase = (process.env.DB_URL ?? '') !== '';

/**
 * The cases that read and write a real database; skipped without one.
 */
export const dbDescribe = hasDatabase === true ? describe : describe.skip;

/**
 * A JSON file of `tests/support/fixtures`: what the PHP returns, measured there and replayed here.
 */
export async function fixture<T>(name: string): Promise<T> {
    return JSON.parse((await readFile(join(fixturesPath, name))).toString()) as T;
}

/**
 * The tables of the measure under the prefix of the suite.
 */
async function measuredTables(): Promise<IMeasuredTable[]> {
    const measured = await fixture<IMeasuredTables>('php-tables.json');

    return measured.tables.map((table) => ({
        name: table.name.replaceAll(measured.prefix, TABLE_PREFIX),
        create: table.create.replaceAll(measured.prefix, TABLE_PREFIX),
        rows: table.rows,
    }));
}

/**
 * Drop the tables of dcore of the suite.
 */
export async function dropDcoreTables(connection: Connection): Promise<void> {
    await connection.createCommand('SET FOREIGN_KEY_CHECKS = 0').execute();

    for (const table of await measuredTables()) {
        await connection.createCommand(`DROP TABLE IF EXISTS \`${table.name}\``).execute();
    }

    await connection.createCommand('SET FOREIGN_KEY_CHECKS = 1').execute();
}

/**
 * Drop the tables of dcore of the suite and create them again, with the rows the migrations write: the wildcard
 * host, the languages, the built-in elastic schemas and their mappings. A column of bits takes a number.
 */
export async function resetDcoreTables(connection: Connection): Promise<void> {
    const tables = await measuredTables();

    await dropDcoreTables(connection);
    await connection.createCommand('SET FOREIGN_KEY_CHECKS = 0').execute();

    for (const table of tables) {
        await connection.createCommand(table.create).execute();

        for (const row of table.rows) {
            const columns = Object.keys(row);
            const params: Record<string, Param> = {};

            columns.forEach((column, position) => {
                const value = row[column];
                const isBit = table.create.includes(`\`${column}\` bit(1)`) === true;

                params[`:v${position}`] = isBit === true && value !== null ? Number(value) : value;
            });

            await connection
                .createCommand(
                    `INSERT INTO \`${table.name}\` (${columns.map((column) => `\`${column}\``).join(', ')}) VALUES (${columns.map((_column, position) => `:v${position}`).join(', ')})`,
                    params,
                )
                .execute();
        }
    }

    await connection.createCommand('SET FOREIGN_KEY_CHECKS = 1').execute();
    connection.getSchema().refresh();
}

/**
 * Give the cases of a suite the tables of dcore: a connection of the suite for the models, the tables dropped and
 * created again before each case, dropped after the last one.
 */
export function useDcoreTables(): void {
    let connection: Connection;

    beforeAll(() => {
        connection = new Connection({ url: process.env.DB_URL as string, tablePrefix: TABLE_PREFIX });
        QueryExpressions.register(connection);
        ConnectionProvider.set(connection);
    });

    beforeEach(async () => {
        await resetDcoreTables(connection);
    });

    afterAll(async () => {
        await dropDcoreTables(connection);
        ConnectionProvider.clear();
        await connection.close();
    });
}
