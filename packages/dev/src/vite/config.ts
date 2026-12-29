import type { PluginOption, ProxyOptions, UserConfig, UserConfigExport } from "vite";

import type { AutoEnhancePlugin } from "./plugin-auto-enhance";
import type { ReactPluginOptions } from "./plugin-react";

import { resolve } from "node:path";
import process from "node:process";

import consola from "consola";
import fs from "fs-extra";
import { defineConfig, loadEnv } from "vite";

import { ENV_APP_PREFIX, ENV_BUILD_PREFIX, ENV_DIR } from "./constants";
import { createAppConfigPlugin } from "./plugin-app-config";
import { createAutoEnhancePlugin, operationColumnWidthPlugin } from "./plugin-auto-enhance";
import { createBrowserSupportPlugin } from "./plugin-browser-support";
import { createConventionalConfigPlugin } from "./plugin-conventional-config";
import { createEslintPlugin } from "./plugin-eslint";
import { createHtmlPlugin } from "./plugin-html";
import { createIconsPlugin } from "./plugin-icons";
import { createInjectionPlugin } from "./plugin-injection";
import { createInspectPlugin } from "./plugin-inspect";
import { createReactPlugin } from "./plugin-react";
import { createRouterPlugin } from "./plugin-router";
import { createStylelintPlugin } from "./plugin-stylelint";
import { createSvgrPlugin } from "./plugin-svgr";
import { createTsconfigPathsResolveConfig } from "./plugin-tsconfig-paths";

export interface DefineConfigOptions {
  resolve?: Pick<NonNullable<UserConfig["resolve"]>, "alias" | "conditions">;
  plugins?: PluginOption[];
  autoEnhancePlugins?: AutoEnhancePlugin[];
  routerHistory?: "hash" | "browser";
  react?: ReactPluginOptions;
  /**
   * The oldest browser a production build has to run in, as Vite's
   * `build.target` names it: `"chrome109"` for Windows 7. The build then
   * lowers its syntax to that browser and brings what else it lacks, and an
   * older one is told to upgrade. Unset, the build is for current browsers.
   */
  browserTarget?: string | string[];
  proxies?: Record<string, string | ProxyOptions>;
}

async function getAppVersion(projectDir: string): Promise<string> {
  const packageJson = await fs.readJson(resolve(projectDir, "package.json"), { encoding: "utf-8" });
  return packageJson.version;
}

export function defineViteConfig(options: DefineConfigOptions = {}): UserConfigExport {
  const {
    resolve,
    plugins = [],
    autoEnhancePlugins = [],
    routerHistory = "browser",
    react,
    browserTarget,
    proxies
  } = options;

  const projectDir = process.cwd();

  return defineConfig(async ({ mode }) => {
    const env = loadEnv(mode, ENV_DIR, [ENV_BUILD_PREFIX, ENV_APP_PREFIX]);

    if (Object.keys(env).length > 0) {
      consola.info("Loaded environment variables:");
      console.table(env);
    }

    const appVersion = await getAppVersion(projectDir);

    const vitePlugins: PluginOption[] = [
      ...plugins,
      createInspectPlugin(),
      createConventionalConfigPlugin({
        appName: env.VEF_APP_NAME,
        appVersion,
        projectDir,
        basePublicPath: env.VEF_BUILD_BASE_PUBLIC_PATH,
        outputDir: env.VEF_BUILD_OUTPUT_DIR,
        serverPort: Number(env.VEF_BUILD_SERVER_PORT),
        browserTarget,
        proxies
      }),
      createAutoEnhancePlugin({
        plugins: [operationColumnWidthPlugin, ...autoEnhancePlugins]
      }),
      createRouterPlugin(projectDir, routerHistory),
      createReactPlugin(react),
      createHtmlPlugin(),
      createInjectionPlugin(),
      createBrowserSupportPlugin(browserTarget),
      createAppConfigPlugin({
        basePublicPath: env.VEF_BUILD_BASE_PUBLIC_PATH,
        outputDir: env.VEF_BUILD_OUTPUT_DIR,
        appName: env.VEF_APP_NAME
      }),
      createIconsPlugin(projectDir),
      createSvgrPlugin(),
      createEslintPlugin(),
      createStylelintPlugin()
    ];

    return {
      resolve: {
        ...resolve,
        ...createTsconfigPathsResolveConfig()
      },
      plugins: vitePlugins.filter(Boolean)
    } satisfies UserConfig;
  });
}
