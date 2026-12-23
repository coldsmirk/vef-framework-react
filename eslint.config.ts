import { defineEslintConfig } from "@coldsmirk/eslint-config";
import { defineConfig } from "eslint/config";

import { tanstackConfig } from "./packages/dev/src/lint/tanstack";

// canon's sealed config + the TanStack Query/Router rules. The project-specific
// `no-legacy-middle-size` rule is deliberately NOT applied here (it ships to applications only via
// `@vef-framework-react/dev`): the framework's own internals — e.g. antd adapters — legitimately use
// the "middle" / "default" literals that rule forbids.
export default defineConfig(
  ...defineEslintConfig({
    type: "app",
    react: true,
    ignores: ["**/*.gen.ts", "**/mockServiceWorker.js", "playground/public/vendor/**"]
  }),
  {
    files: ["playground/src/mocks/**/*"],
    rules: {
      "unicorn/no-top-level-side-effects": "off"
    }
  },
  {
    // Shipped runtime code must not carry debug logging: `console.log("DBG"...)`
    // calls reached npm in v2.19.0, firing on every render of every option-backed
    // field. warn / error / info stay allowed — they are the framework's real
    // diagnostic channel (a failed data-source resolve, a failed effect, and
    // `editor/toolbar/notify.ts`'s provider-less fallback all use them).
    // `packages/dev` is exempt: it is build tooling, where stdout IS the output.
    files: ["packages/*/src/**/*.{ts,tsx}"],
    ignores: ["packages/dev/**"],
    rules: {
      "no-console": ["error", { allow: ["warn", "error", "info"] }]
    }
  },
  {
    // A designer's lists grow with the user's fields, nodes and host catalogs,
    // so every dropdown there decides on its search by itself. The canvas only
    // draws disabled previews of the fields.
    files: [
      "packages/form-editor/src/editor/**/*.tsx",
      "packages/approval-flow-editor/src/**/*.tsx",
      "packages/approval/src/pages/flow-page/designer/**/*.tsx"
    ],
    ignores: ["packages/form-editor/src/editor/canvas/**", "**/*.test.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@vef-framework-react/components",
              importNames: ["Select"],
              message: "Use `SearchableSelect`: it searches by label once the list is long."
            }
          ]
        }
      ]
    }
  },
  ...tanstackConfig
);
