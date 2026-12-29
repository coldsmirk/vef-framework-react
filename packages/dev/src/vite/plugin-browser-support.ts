import type { Plugin } from "vite";

import { collectColorMixes } from "./browser-support/color-mixes";
import { createBrowserNoticeScript } from "./browser-support/notice";
import { readPolyfills } from "./browser-support/polyfills";
import { ASSETS_DIR } from "./constants";

const CHROME_TARGET_REGEX = /^chrome(?<version>\d+)/i;

function toMinimumChromeVersion(targets: readonly string[]): number | undefined {
  const versions = targets.map(target => Number(CHROME_TARGET_REGEX.exec(target)?.groups?.version)).filter(version => version > 0);

  return versions.length > 0 ? Math.min(...versions) : undefined;
}

/**
 * Create the plugin that carries a production build to the browsers named by
 * `browserTarget`. Lowering the syntax is Vite's; this adds what no compiler
 * can: the runtime library, the color mixes for the runtime to compute, and a
 * notice for a browser older than the target.
 */
export function createBrowserSupportPlugin(browserTarget: string | string[] | undefined): Plugin | undefined {
  if (browserTarget === undefined) {
    return undefined;
  }

  const minimumChromeVersion = toMinimumChromeVersion([browserTarget].flat());
  let base = "/";
  let scriptFileName: string | undefined;

  return {
    name: "vef-framework:browser-support",
    apply: "build",
    configResolved(config) {
      ({ base } = config);
    },
    generateBundle(_, bundle) {
      const stylesheets = Object.values(bundle)
        .filter(file => file.type === "asset" && file.fileName.endsWith(".css"))
        .map(file => file.type === "asset" ? String(file.source) : "");
      const colorMixes = JSON.stringify(collectColorMixes(stylesheets));

      /* eslint-disable unicorn/no-this-outside-of-class -- the plugin context is handed over as `this` */
      scriptFileName = this.getFileName(this.emitFile({
        type: "asset",
        name: "browser-support.js",
        source: `window.__VEF_COLOR_MIXES__=${colorMixes};\n${readPolyfills()}`
      }));
      /* eslint-enable unicorn/no-this-outside-of-class -- end of the plugin context use */
    },
    transformIndexHtml: {
      // The framework's HTML plugin replaces the whole template in its `pre` hook.
      order: "post",
      handler: () => [
        {
          tag: "script",
          attrs: { src: `${base}${scriptFileName ?? `${ASSETS_DIR}/js/browser-support.js`}` },
          injectTo: "head-prepend"
        },
        ...minimumChromeVersion === undefined
          ? []
          : [
              {
                tag: "script",
                children: createBrowserNoticeScript(minimumChromeVersion),
                injectTo: "body-prepend" as const
              }
            ]
      ]
    }
  };
}
