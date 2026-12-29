import type { SerializedStyles } from "@emotion/react";
import type { ThemeConfig } from "antd";

import { useIsomorphicEffect } from "@vef-framework-react/hooks";

import { syncColorMixes } from "../_base";

interface ColorMixSyncProps {
  theme: ThemeConfig;
  variables: SerializedStyles;
}

/**
 * Recomputes the color mixes when what they are mixed from changes: the theme
 * tokens or the palette variables.
 */
export default function ColorMixSync({ theme, variables }: ColorMixSyncProps): null {
  useIsomorphicEffect(() => {
    syncColorMixes();
  }, [theme, variables]);

  return null;
}
