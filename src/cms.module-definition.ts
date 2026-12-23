/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { ConfigurableModuleBuilder } from '@nestjs/common';
import type { ICmsModuleOptions } from './interfaces/cms-module.interfaces';

/**
 * The class `SettingsModule` extends — it gives it `forRoot()` and `forRootAsync()` — the token the options of the
 * module are injected under, and the type of what `forRootAsync()` takes.
 */
export const {
    ConfigurableModuleClass,
    MODULE_OPTIONS_TOKEN: CMS_MODULE_OPTIONS,
    ASYNC_OPTIONS_TYPE: CMS_MODULE_ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<ICmsModuleOptions>()
    .setClassMethodName('forRoot')
    .build();
