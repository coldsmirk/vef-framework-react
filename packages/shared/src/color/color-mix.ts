import type { RgbaColor } from "colord";

import { isValidColor, toRgbColor } from "./color-ops";

const COLOR_MIX = "color-mix(";
const SRGB_METHOD_REGEX = /^in\s+srgb$/i;
const PERCENTAGE_REGEX = /^[\d.]+%$/;
const WHITESPACE_REGEX = /\s+/;
const VARIABLE_PREFIX = "--vef-mix-";

interface MixOperand {
  color: string;
  percentage?: number;
}

/**
 * The index of the parenthesis closing the one at `openIndex`, or -1.
 */
function findClosingParenthesis(value: string, openIndex: number): number {
  let depth = 0;

  for (let index = openIndex; index < value.length; index++) {
    if (value[index] === "(") {
      depth++;
    } else if (value[index] === ")" && --depth === 0) {
      return index;
    }
  }

  return -1;
}

function splitArguments(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let index = 0; index < value.length; index++) {
    if (value[index] === "(") {
      depth++;
    } else if (value[index] === ")") {
      depth--;
    } else if (value[index] === "," && depth === 0) {
      parts.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }

  parts.push(value.slice(start).trim());

  return parts;
}

/**
 * Replace every call of the CSS function `name` (outermost first) in a value.
 */
function replaceFunction(value: string, name: string, replace: (call: string) => string): string {
  let output = "";
  let position = 0;

  while (true) {
    const start = value.indexOf(name, position);
    const end = start === -1 ? -1 : findClosingParenthesis(value, start + name.length - 1);

    if (end === -1) {
      return output + value.slice(position);
    }

    output += value.slice(position, start) + replace(value.slice(start, end + 1));
    position = end + 1;
  }
}

/**
 * Replace every `color-mix()` in a CSS value or style text. A mix nested in
 * another is part of the outer one.
 *
 * @param value - The CSS text
 * @param replace - Receives each `color-mix(...)` and returns what stands in its place
 * @returns The CSS text with every mix replaced
 */
export function replaceColorMixes(value: string, replace: (expression: string) => string): string {
  return replaceFunction(value, COLOR_MIX, replace);
}

/**
 * The custom property that carries the computed color of a `color-mix()`
 * where the browser cannot mix colors itself. Equal mixes share one property,
 * whatever their spacing.
 *
 * @param expression - The `color-mix(...)` expression
 * @returns The custom property name, such as `--vef-mix-vef-color-primary-15p-transparent`
 */
export function getColorMixVariable(expression: string): string {
  const readable = expression
    .slice(COLOR_MIX.length, -1)
    .toLowerCase()
    .replace(/^\s*in\s+srgb\s*,/, "")
    .replaceAll("var(", "")
    .replaceAll(".", "_")
    .replaceAll("%", "p")
    .replaceAll(/\W+/g, "-")
    .replaceAll(/^-+|-+$/g, "");

  return VARIABLE_PREFIX + readable;
}

function resolveVariables(value: string, resolveVariable: (name: string) => string): string {
  return replaceFunction(value, "var(", call => {
    const body = call.slice("var(".length, -1);
    const [name = ""] = splitArguments(body);
    const resolved = resolveVariable(name).trim();

    if (resolved) {
      return resolveVariables(resolved, resolveVariable);
    }

    const separator = body.indexOf(",");

    return separator === -1 ? "" : resolveVariables(body.slice(separator + 1).trim(), resolveVariable);
  });
}

function parseOperand(argument: string): MixOperand {
  const words = argument.split(WHITESPACE_REGEX);
  const index = words.findIndex(word => PERCENTAGE_REGEX.test(word));

  if (index !== 0 && index !== words.length - 1) {
    return { color: argument };
  }

  const [percentage = ""] = words.splice(index, 1);

  return { color: words.join(" "), percentage: Number(percentage.slice(0, -1)) };
}

function parseColor(color: string): RgbaColor | undefined {
  const mixed = color.startsWith(COLOR_MIX) ? mix(color) : color;

  return mixed !== undefined && isValidColor(mixed) ? toRgbColor(mixed) : undefined;
}

/**
 * Mix two colors in sRGB as CSS Color 5 defines it: on premultiplied channels,
 * with percentages that do not add up to 100% normalized, and a shortfall
 * taken from the alpha.
 */
function mix(expression: string): string | undefined {
  const [method = "", ...operands] = splitArguments(expression.slice(COLOR_MIX.length, -1));

  if (!SRGB_METHOD_REGEX.test(method) || operands.length !== 2) {
    return undefined;
  }

  const [first, second] = operands.map(argument => parseOperand(argument)) as [MixOperand, MixOperand];
  const firstColor = parseColor(first.color);
  const secondColor = parseColor(second.color);
  const firstPercentage = first.percentage ?? 100 - (second.percentage ?? 50);
  const secondPercentage = second.percentage ?? 100 - firstPercentage;
  const total = firstPercentage + secondPercentage;

  if (!firstColor || !secondColor || total <= 0) {
    return undefined;
  }

  const firstWeight = firstColor.a * firstPercentage / total;
  const secondWeight = secondColor.a * secondPercentage / total;
  const alpha = firstWeight + secondWeight;

  function mixChannel(channel: "r" | "g" | "b"): number {
    return alpha === 0 ? 0 : Math.round((firstColor![channel] * firstWeight + secondColor![channel] * secondWeight) / alpha);
  }

  return `rgba(${mixChannel("r")}, ${mixChannel("g")}, ${mixChannel("b")}, ${Number((alpha * Math.min(total / 100, 1)).toFixed(4))})`;
}

/**
 * Compute a `color-mix()` to a plain color, for a browser without the function
 * (Chrome before 111) or a place that needs a literal. Only the sRGB color
 * space is supported.
 *
 * @param expression - The `color-mix(...)` expression
 * @param resolveVariable - Returns the value of a custom property, or an empty string where it is not set
 * @returns The color as `rgba()`, or `undefined` when an operand is not a known color
 */
export function computeColorMix(expression: string, resolveVariable: (name: string) => string = () => ""): string | undefined {
  return mix(resolveVariables(expression, resolveVariable));
}
