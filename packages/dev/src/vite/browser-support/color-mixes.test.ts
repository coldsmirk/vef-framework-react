import postcss from "postcss";
import { describe, expect, it } from "vitest";

import { collectColorMixes, createColorMixPostcssPlugin } from "./color-mixes";

const HASHED_VARIABLE_REGEX = /--vef-mix-[\da-f]{10}/g;

function transform(css: string): string {
  return postcss([createColorMixPostcssPlugin()]).process(css, { from: undefined }).css;
}

function anonymize(css: string): string {
  return css.replaceAll(HASHED_VARIABLE_REGEX, "--mix");
}

function collect(...stylesheets: string[]): string[] {
  return collectColorMixes(stylesheets.map(css => transform(css))).map(({ selector, expression }) => `${selector} ${expression}`);
}

describe("browser-support/createColorMixPostcssPlugin", () => {
  it("lets a computed color stand in and keeps the mix as the fallback", () => {
    expect(anonymize(transform(".a { border: 1px solid color-mix(in srgb, var(--accent) 12%, transparent) }")))
      .toBe(".a { border: 1px solid var(--mix, color-mix(in srgb, var(--accent) 12%, transparent)) }");
  });

  it("covers every mix of a value and the value of a custom property", () => {
    expect(anonymize(transform(".a { --x: linear-gradient(color-mix(in srgb, red, blue), color-mix(in srgb, red, white)) }")))
      .toBe(".a { --x: linear-gradient(var(--mix, color-mix(in srgb, red, blue)), var(--mix, color-mix(in srgb, red, white))) }");
  });

  it("leaves a color space it cannot compute", () => {
    const css = ".a { color: color-mix(in oklab, red, blue) }";

    expect(transform(css)).toBe(css);
  });
});

describe("browser-support/collectColorMixes", () => {
  it("computes a mix from the theme on the root element, once for equal mixes", () => {
    const css = ".a { color: color-mix(in srgb, var(--primary) 12%, transparent) }";

    expect(collect(css, css.replace(".a", ".b"))).toEqual([":root color-mix(in srgb, var(--primary) 12%, transparent)"]);
  });

  it("follows a property to the rules that set it, in whichever stylesheet they are", () => {
    expect(collect(
      ".tag { background: color-mix(in srgb, var(--accent) 12%, var(--base)) }",
      ".red { --accent: var(--red) } .blue { --accent: #00f }"
    )).toEqual([
      ":root color-mix(in srgb, var(--accent) 12%, var(--base))",
      ".red color-mix(in srgb, var(--red) 12%, var(--base))",
      ".blue color-mix(in srgb, #00f 12%, var(--base))"
    ]);
  });

  it("skips a mix the minifier has already computed", () => {
    expect(collectColorMixes([".tag { background: var(--vef-mix-0123456789, #ff00001f) }"])).toEqual([]);
  });

  it("does not follow a property a media query sets", () => {
    expect(collect(
      ".tag { background: color-mix(in srgb, var(--accent) 12%, transparent) }",
      "@media print { .red { --accent: red } }"
    )).toEqual([":root color-mix(in srgb, var(--accent) 12%, transparent)"]);
  });
});
