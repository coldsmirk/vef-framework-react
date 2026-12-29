import type {} from "../../../global";

import { computeColorMix, getColorMixVariable, replaceColorMixes } from "@vef-framework-react/shared";

/**
 * A computed mix: the custom property carrying it and where it is set.
 */
interface ColorMixRule {
  selector: string;
  variable: string;
  expression: string;
}

const ROOT_SELECTOR = ":root";
const STYLE_ATTRIBUTE = "data-vef-color-mix";

/**
 * Whether the browser lacks `color-mix()` (Chrome before 111, the last one
 * Windows 7 runs being 109). Such a browser drops a declaration holding one,
 * so the mixes are computed here from the current theme and handed to it as
 * custom properties.
 */
export const isColorMixMissing = typeof CSS !== "undefined"
  && typeof CSS.supports === "function"
  && !CSS.supports("color", "color-mix(in srgb, red, blue)");

const rules = new Map<string, ColorMixRule>();
let styleElement: HTMLStyleElement | undefined;

function addRule(rule: ColorMixRule): boolean {
  const key = `${rule.selector}|${rule.variable}`;

  if (rules.has(key)) {
    return false;
  }

  rules.set(key, rule);
  return true;
}

function renderRule({
  selector,
  variable,
  expression
}: ColorMixRule, rootStyle: CSSStyleDeclaration): string {
  const color = computeColorMix(expression, name => rootStyle.getPropertyValue(name));

  return color === undefined ? "" : `${selector}{${variable}:${color}}`;
}

/**
 * Compute every known mix from the custom properties of the root element. Runs
 * whenever the theme that sets them has changed; until its first run, mixes
 * are only collected, since there is no theme to compute them from.
 */
export function syncColorMixes(): void {
  if (!isColorMixMissing) {
    return;
  }

  const stylesheetRules = globalThis.__VEF_COLOR_MIXES__ ?? [];

  for (const rule of stylesheetRules) {
    addRule(rule);
  }

  if (!styleElement) {
    styleElement = document.createElement("style");
    styleElement.setAttribute(STYLE_ATTRIBUTE, "");
    document.head.append(styleElement);
  }

  const rootStyle = getComputedStyle(document.documentElement);
  styleElement.textContent = Array.from(rules.values(), rule => renderRule(rule, rootStyle)).join("");
}

function resolveColorMix(expression: string): string {
  const rule: ColorMixRule = {
    selector: ROOT_SELECTOR,
    variable: getColorMixVariable(expression),
    expression
  };

  if (addRule(rule) && styleElement) {
    styleElement.append(renderRule(rule, getComputedStyle(document.documentElement)));
  }

  return `var(${rule.variable})`;
}

/**
 * Make the mixes in a style text readable to the browser at hand: unchanged
 * where it can mix colors, otherwise as references to their computed colors.
 */
export function resolveColorMixes(styles: string): string {
  return isColorMixMissing ? replaceColorMixes(styles, resolveColorMix) : styles;
}

/**
 * Mix a color into another by percentage, as a CSS color for an inline style,
 * an SVG attribute or a custom property. Styles written with Emotion or in a
 * stylesheet can use `color-mix(in srgb, ...)` itself; an inline style cannot,
 * because nothing stands between it and a browser without the function.
 *
 * @param color - The color, a theme variable such as `globalCssVars.colorPrimary` included
 * @param percentage - The share of `color`, from 0 to 100
 * @param base - What it is mixed into; transparent by default, which makes a translucent tint
 * @returns The mixed color
 */
export function colorMix(color: string, percentage: number, base = "transparent"): string {
  return resolveColorMixes(`color-mix(in srgb, ${color} ${percentage}%, ${base})`);
}
