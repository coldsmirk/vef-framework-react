import { formatFileTypes, parseFileTypes } from "./file-types";

describe("parseFileTypes", () => {
  it("reads nothing as no limit", () => {
    expect(parseFileTypes(undefined)).toEqual([]);
    expect(parseFileTypes(" , ")).toEqual([]);
  });

  it("reads the formats of a preset as the preset, whatever their order or case", () => {
    expect(parseFileTypes("image/*,.pdf")).toEqual(["image", "pdf"]);
    expect(parseFileTypes(".DOCX, .doc")).toEqual(["word"]);
  });

  it("keeps formats no preset covers in full as they are", () => {
    expect(parseFileTypes(".docx,.dwg,image/png")).toEqual([".docx", ".dwg", "image/png"]);
  });
});

describe("formatFileTypes", () => {
  it("writes presets and typed extensions as one attribute", () => {
    expect(formatFileTypes(["image", "word", "DWG", ".dcm"])).toBe("image/*,.doc,.docx,.dwg,.dcm");
  });

  it("writes each format once", () => {
    expect(formatFileTypes(["word", ".docx"])).toBe(".doc,.docx");
  });

  it("drops text that names no format", () => {
    expect(formatFileTypes(["图 片", "pdf"])).toBe(".pdf");
    expect(formatFileTypes(["图 片"])).toBeUndefined();
    expect(formatFileTypes([])).toBeUndefined();
  });

  it("round-trips an attribute written by hand", () => {
    expect(formatFileTypes(parseFileTypes(".pdf,image/*,.dwg,application/json"))).toBe("image/*,.pdf,.dwg,application/json");
  });
});
