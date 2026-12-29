import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

/**
 * What core-js leaves out because it belongs to the browser rather than to the
 * language. `crypto.randomUUID` is missing in every browser on a page served
 * over plain HTTP, as deployments inside a private network often are.
 */
const WEB_API_POLYFILLS = `
if (window.crypto && !crypto.randomUUID) {
  crypto.randomUUID = function () {
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, function (digit) {
      return (digit ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (digit / 4)))).toString(16);
    });
  };
}
`;

/**
 * The runtime library an older browser lacks, as a classic script: it has to
 * run before the module scripts, whose framework chunks use it while loading.
 */
export function readPolyfills(): string {
  const require = createRequire(import.meta.url);

  return `${readFileSync(require.resolve("core-js-bundle/minified.js"), "utf-8")}\n${WEB_API_POLYFILLS}`;
}
