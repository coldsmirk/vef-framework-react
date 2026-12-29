import type { EmotionCache } from "@emotion/cache";

import createCache from "@emotion/cache";

import { resolveColorMixes } from "../_base";

/**
 * Create the Emotion cache every framework and application style goes through,
 * with the color mixes in them resolved for the browser at hand.
 */
export function createEmotionCache(): EmotionCache {
  const cache = createCache({ key: "vef" });
  const { insert } = cache;

  cache.insert = (selector, serialized, sheet, shouldCache) => insert(
    selector,
    { ...serialized, styles: resolveColorMixes(serialized.styles) },
    sheet,
    shouldCache
  );

  return cache;
}
