/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { ConfigurableModuleBuilder } from '@nestjs/common';
import type { ISsrModuleOptions } from './interfaces/ssr-module.interfaces';

/**
 * The class `SsrModule` extends — it gives it `forRoot()` and `forRootAsync()` — and the token its options are
 * injected under.
 */
export const {
    ConfigurableModuleClass,
    MODULE_OPTIONS_TOKEN: SSR_MODULE_OPTIONS,
} = new ConfigurableModuleBuilder<ISsrModuleOptions>()
    .setClassMethodName('forRoot')
    .build();
