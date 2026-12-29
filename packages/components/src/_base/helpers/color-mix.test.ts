import type * as colorMixModule from "./color-mix";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const EXPRESSION = "color-mix(in srgb, var(--vef-color-primary) 15%, transparent)";
const VARIABLE = "--vef-mix-vef-color-primary-15p-transparent";

/**
 * The module decides on loading whether the browser can mix colors, so each
 * case loads it afresh.
 */
function loadWith(isSupported: boolean): Promise<typeof colorMixModule> {
  vi.resetModules();
  vi.stubGlobal("CSS", { supports: () => isSupported });

  return import("./color-mix");
}

function readRules(): string {
  return document.querySelector("style[data-vef-color-mix]")?.textContent ?? "";
}

describe("_base/color-mix", () => {
  beforeEach(() => {
    document.documentElement.style.setProperty("--vef-color-primary", "#155dfc");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute("style");
    document.querySelector("style[data-vef-color-mix]")?.remove();
  });

  it("leaves mixing to a browser that can", async () => {
    const {
      colorMix,
      resolveColorMixes,
      syncColorMixes
    } = await loadWith(true);

    syncColorMixes();

    expect(colorMix("var(--vef-color-primary)", 15)).toBe(EXPRESSION);
    expect(resolveColorMixes(`background:${EXPRESSION};`)).toBe(`background:${EXPRESSION};`);
    expect(document.querySelector("style[data-vef-color-mix]")).toBeNull();
  });

  it("computes a mix met before the theme once the theme is there", async () => {
    const { resolveColorMixes, syncColorMixes } = await loadWith(false);

    expect(resolveColorMixes(`background:${EXPRESSION};`)).toBe(`background:var(${VARIABLE});`);
    expect(readRules()).toBe("");

    syncColorMixes();

    expect(readRules()).toBe(`:root{${VARIABLE}:rgba(21, 93, 252, 0.15)}`);
  });

  it("computes a mix met later at once, and only once", async () => {
    const { colorMix, syncColorMixes } = await loadWith(false);

    syncColorMixes();
    colorMix("var(--vef-color-primary)", 15);
    colorMix("var(--vef-color-primary)", 15);

    expect(readRules()).toBe(`:root{${VARIABLE}:rgba(21, 93, 252, 0.15)}`);
  });

  it("follows the theme", async () => {
    const { colorMix, syncColorMixes } = await loadWith(false);

    colorMix("var(--vef-color-primary)", 50, "#fff");
    syncColorMixes();
    document.documentElement.style.setProperty("--vef-color-primary", "#000");
    syncColorMixes();

    expect(readRules()).toBe(":root{--vef-mix-vef-color-primary-50p-fff:rgba(128, 128, 128, 1)}");
  });

  it("computes the mixes of the application's stylesheets where they are set", async () => {
    vi.stubGlobal("__VEF_COLOR_MIXES__", [
      {
        selector: ":root",
        variable: "--vef-mix-a",
        expression: "color-mix(in srgb, var(--accent) 10%, transparent)"
      },
      {
        selector: ".tone",
        variable: "--vef-mix-a",
        expression: EXPRESSION
      }
    ]);
    const { syncColorMixes } = await loadWith(false);

    syncColorMixes();

    // `--accent` is unknown on the root element, so there is nothing to set there.
    expect(readRules()).toBe(".tone{--vef-mix-a:rgba(21, 93, 252, 0.15)}");
  });
});
