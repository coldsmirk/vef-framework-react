import type { Declaration, Plugin as PostcssPlugin } from "postcss";
import type { FunctionNode } from "postcss-value-parser";

import { createHash } from "node:crypto";

import { parse } from "postcss";
import parseValue from "postcss-value-parser";

/**
 * A color the runtime computes for a browser without `color-mix()`: the custom
 * property to set, on which elements, and from which expression.
 */
export interface ColorMixRule {
  selector: string;
  variable: string;
  expression: string;
}

const COLOR_MIX = "color-mix";
const VARIABLE_PREFIX = "--vef-mix-";
const ROOT_SELECTOR = ":root";
const SRGB_METHOD_REGEX = /^in\s+srgb$/i;

function getMethod({ nodes }: FunctionNode): string {
  return parseValue.stringify(nodes.slice(0, nodes.findIndex(node => node.type === "div"))).trim();
}

function toVariable(expression: string): string {
  return VARIABLE_PREFIX + createHash("sha256").update(expression).digest("hex").slice(0, 10);
}

/**
 * Lets a computed color stand in for every `color-mix()` of a stylesheet:
 * `color-mix(E)` becomes `var(--vef-mix-<hash>, color-mix(E))`. A browser that
 * mixes colors never has the property set and uses the fallback, so nothing
 * changes for it.
 */
export function createColorMixPostcssPlugin(): PostcssPlugin {
  return {
    postcssPlugin: "vef-framework:color-mix",
    OnceExit(root) {
      root.walkDecls(declaration => {
        if (!declaration.value.includes(COLOR_MIX)) {
          return;
        }

        declaration.value = parseValue(declaration.value).walk(node => {
          if (node.type !== "function" || node.value !== COLOR_MIX || !SRGB_METHOD_REGEX.test(getMethod(node))) {
            return;
          }

          const expression = parseValue.stringify(node);
          Object.assign(node, { type: "word", value: `var(${toVariable(expression)}, ${expression})` });
        }).toString();
      });
    }
  };
}

function findMixReferences(value: string): Map<string, string> {
  const references = new Map<string, string>();

  parseValue(value).walk(node => {
    if (node.type !== "function" || node.value !== "var") {
      return;
    }

    const [name, , mix] = node.nodes;

    // The minifier mixes literal colors itself, which leaves nothing to compute.
    if (name?.value.startsWith(VARIABLE_PREFIX) && mix?.type === "function" && mix.value === COLOR_MIX) {
      references.set(name.value, parseValue.stringify(mix));
    }
  });

  return references;
}

/**
 * The expression with every read of the property `name` replaced by `value`,
 * or `undefined` when it does not read it.
 */
function substituteVariable(expression: string, name: string, value: string): string | undefined {
  let isRead = false;

  const substituted = parseValue(expression).walk(node => {
    if (!(node.type === "function" && node.value === "var" && node.nodes[0]?.value === name)) {
      return;
    }

    isRead = true;
    Object.assign(node, { type: "word", value });
    return false;
  }).toString();

  return isRead ? substituted : undefined;
}

/**
 * The selector of the rule a declaration belongs to, unless a condition such as
 * a media query decides whether it applies.
 */
function getUnconditionalSelector({ parent }: Declaration): string | undefined {
  return parent?.type === "rule" && parent.parent?.type === "root" ? (parent as unknown as { selector: string }).selector : undefined;
}

/**
 * Collect the colors to compute from the finished stylesheets. A mix is
 * computed from the theme on the root element, and once more for every rule
 * that sets a property it reads (`--accent` on a tone class), so that it
 * follows that property to the same elements.
 */
export function collectColorMixes(stylesheets: readonly string[]): ColorMixRule[] {
  const expressions = new Map<string, string>();
  const setters: Array<{ selector: string; name: string; value: string }> = [];

  for (const stylesheet of stylesheets) {
    parse(stylesheet).walkDecls(declaration => {
      const { prop, value } = declaration;

      if (value.includes(VARIABLE_PREFIX)) {
        for (const [variable, expression] of findMixReferences(value)) {
          expressions.set(variable, expression);
        }
      }

      const selector = prop.startsWith("--") ? getUnconditionalSelector(declaration) : undefined;

      if (selector !== undefined) {
        setters.push({
          selector,
          name: prop,
          value: value.trim()
        });
      }
    });
  }

  return Array.from(expressions, ([variable, expression]) => [
    {
      selector: ROOT_SELECTOR,
      variable,
      expression
    },
    ...setters.flatMap(({
      selector,
      name,
      value
    }) => {
      const substituted = substituteVariable(expression, name, value);

      return substituted === undefined
        ? []
        : [
            {
              selector,
              variable,
              expression: substituted
            }
          ];
    })
  ]).flat();
}
