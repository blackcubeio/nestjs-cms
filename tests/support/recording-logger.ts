/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { LoggerService } from '@nestjs/common';

/**
 * A logger of a Nest application that keeps the error lines and the warning lines it is given, and writes nothing.
 */
export class RecordingLogger implements LoggerService {
    readonly errors: string[] = [];

    readonly warnings: string[] = [];

    error(message: unknown): void {
        this.errors.push(String(message));
    }

    log(): void {
    }

    warn(message: unknown): void {
        this.warnings.push(String(message));
    }
}
