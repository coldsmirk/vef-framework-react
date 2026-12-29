import type { UserConfig } from "vite";

import { createColorMixPostcssPlugin } from "./browser-support/color-mixes";

type PostcssConfig = Exclude<NonNullable<UserConfig["css"]>["postcss"], string | undefined>;

/**
 * Create the PostCSS config
 *
 * @param supportsOlderBrowsers - Whether the build targets browsers older than the default
 */
export function createPostcssConfig(supportsOlderBrowsers: boolean): PostcssConfig {
  return {
    map: false,
    plugins: supportsOlderBrowsers ? [createColorMixPostcssPlugin()] : []
  };
}
