/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ConfigurableModuleClass } from './cms.module-definition';
import { SettingsService } from './services/settings.service';

/**
 * The settings of the CMS: the options given to `CmsModule` and the environment of the application (`.env`), read
 * by `SettingsService`. `CmsModule` and `SsrModule` both read their configuration from it.
 *
 * `ConfigModule` is exported: an application that imports `CmsModule` reads its own environment through the
 * `ConfigService` of `@nestjs/config`.
 */
@Module({
    imports: [
        ConfigModule.forRoot(),
    ],
    providers: [
        SettingsService,
    ],
    exports: [
        ConfigModule,
        SettingsService,
    ],
})
export class SettingsModule extends ConfigurableModuleClass {
}
