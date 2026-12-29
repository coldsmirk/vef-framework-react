import { describe, expect, it } from "vitest";

import { computeColorMix, getColorMixVariable, replaceColorMixes } from "..";

describe("color/color-mix", () => {
  describe("computeColorMix", () => {
    // Expected values are what Chrome computes for the same expressions.
    it.each([
      ["color-mix(in srgb, #155dfc 15%, transparent)", "rgba(21, 93, 252, 0.15)"],
      ["color-mix(in srgb, #155dfc 55%, #fff)", "rgba(126, 166, 253, 1)"],
      ["color-mix(in srgb, red, blue)", "rgba(128, 0, 128, 1)"],
      ["color-mix(in srgb, red, blue 25%)", "rgba(191, 0, 64, 1)"],
      ["color-mix(in srgb, 25% red, blue)", "rgba(64, 0, 191, 1)"],
      ["color-mix(in srgb, transparent, transparent)", "rgba(0, 0, 0, 0)"]
    ])("mixes %s", (expression, expected) => {
      expect(computeColorMix(expression)).toBe(expected);
    });

    it("weighs translucent colors by their alpha", () => {
      expect(computeColorMix("color-mix(in srgb, rgba(255, 0, 0, 0.2) 50%, blue)")).toBe("rgba(43, 0, 213, 0.6)");
    });

    it("scales percentages over 100% down and takes a shortfall from the alpha", () => {
      expect(computeColorMix("color-mix(in srgb, red 150%, blue 50%)")).toBe("rgba(191, 0, 64, 1)");
      expect(computeColorMix("color-mix(in srgb, red 20%, blue 20%)")).toBe("rgba(128, 0, 128, 0.4)");
    });

    it("mixes a mix", () => {
      expect(computeColorMix("color-mix(in srgb, color-mix(in srgb, red, blue) 50%, transparent)")).toBe("rgba(128, 0, 128, 0.5)");
    });

    it("reads custom properties, through one another and with a fallback", () => {
      const variables: Record<string, string> = { "--accent": " var(--primary)", "--primary": "#155dfc" };
      const resolve = (name: string) => variables[name] ?? "";

      expect(computeColorMix("color-mix(in srgb, var(--accent) 15%, transparent)", resolve)).toBe("rgba(21, 93, 252, 0.15)");
      expect(computeColorMix("color-mix(in srgb, var(--missing, rgb(255, 0, 0)) 50%, transparent)", resolve)).toBe("rgba(255, 0, 0, 0.5)");
    });

    it("computes nothing from an unknown color, another color space or a malformed mix", () => {
      expect(computeColorMix("color-mix(in srgb, var(--missing) 15%, transparent)")).toBeUndefined();
      expect(computeColorMix("color-mix(in srgb, currentColor 6%, transparent)")).toBeUndefined();
      expect(computeColorMix("color-mix(in oklab, red, blue)")).toBeUndefined();
      expect(computeColorMix("color-mix(in srgb, red)")).toBeUndefined();
      expect(computeColorMix("color-mix(in srgb, red 0%, blue 0%)")).toBeUndefined();
    });
  });

  describe("replaceColorMixes", () => {
    it("replaces every mix and leaves the rest of the text", () => {
      expect(replaceColorMixes(
        "background: linear-gradient(90deg, color-mix(in srgb, var(--a, rgb(1, 2, 3)) 5%, transparent), color-mix(in srgb, red, blue)); color: red",
        () => "MIX"
      )).toBe("background: linear-gradient(90deg, MIX, MIX); color: red");
    });

    it("hands over a mix with the mixes nested in it", () => {
      const seen: string[] = [];

      replaceColorMixes("color-mix(in srgb, color-mix(in srgb, red, blue), blue)", expression => {
        seen.push(expression);
        return "";
      });

      expect(seen).toEqual(["color-mix(in srgb, color-mix(in srgb, red, blue), blue)"]);
    });

    it("leaves an unclosed mix alone", () => {
      expect(replaceColorMixes("color-mix(in srgb, red", () => "MIX")).toBe("color-mix(in srgb, red");
    });
  });

  describe("getColorMixVariable", () => {
    it("names a mix by what it mixes, whatever its spacing", () => {
      expect(getColorMixVariable("color-mix(in srgb, var(--vef-color-primary) 15%, transparent)")).toBe("--vef-mix-vef-color-primary-15p-transparent");
      expect(getColorMixVariable("color-mix(in srgb,var(--vef-color-primary) 15%,transparent)")).toBe("--vef-mix-vef-color-primary-15p-transparent");
    });

    it("tells percentages apart", () => {
      expect(getColorMixVariable("color-mix(in srgb, red 1.5%, blue)")).not.toBe(getColorMixVariable("color-mix(in srgb, red 15%, blue)"));
    });
  });
});
