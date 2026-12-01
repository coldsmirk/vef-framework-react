import {
  normalizeClearedRangeValue,
  normalizeClearedValue,
  normalizeTextFieldValue
} from "./normalize-value";

describe("form/helpers/normalize-value", () => {
  describe("normalizeClearedValue", () => {
    it("maps undefined to null", () => {
      expect(normalizeClearedValue<string>(undefined)).toBeNull();
    });

    it("preserves null as null", () => {
      expect(normalizeClearedValue<string>(null)).toBeNull();
    });

    it("preserves zero as 0", () => {
      expect(normalizeClearedValue(0)).toBe(0);
    });

    it("preserves false as false", () => {
      expect(normalizeClearedValue(false)).toBe(false);
    });

    it("preserves empty string verbatim", () => {
      expect(normalizeClearedValue("")).toBe("");
    });

    it("preserves empty arrays verbatim", () => {
      const empty: string[] = [];

      expect(normalizeClearedValue(empty)).toBe(empty);
    });

    it("preserves non-empty scalar values", () => {
      expect(normalizeClearedValue("active")).toBe("active");
    });
  });

  describe("normalizeTextFieldValue", () => {
    it("maps empty string to null by default", () => {
      expect(normalizeTextFieldValue("")).toBeNull();
    });

    it("maps undefined to null by default", () => {
      expect(normalizeTextFieldValue(undefined)).toBeNull();
    });

    it("maps null to null by default", () => {
      expect(normalizeTextFieldValue(null)).toBeNull();
    });

    it("preserves non-empty text", () => {
      expect(normalizeTextFieldValue("hello")).toBe("hello");
    });

    it("preserves empty string when preserveEmptyString is true", () => {
      expect(normalizeTextFieldValue("", true)).toBe("");
    });

    it("normalizes undefined to empty string when preserveEmptyString is true", () => {
      expect(normalizeTextFieldValue(undefined, true)).toBe("");
    });

    it("normalizes null to empty string when preserveEmptyString is true", () => {
      expect(normalizeTextFieldValue(null, true)).toBe("");
    });
  });

  describe("normalizeClearedRangeValue", () => {
    it("maps null to null", () => {
      expect(normalizeClearedRangeValue(null)).toBeNull();
    });

    it("maps undefined to null", () => {
      expect(normalizeClearedRangeValue(undefined)).toBeNull();
    });

    it("maps an all-null tuple to null", () => {
      expect(normalizeClearedRangeValue([null, null])).toBeNull();
    });

    it("maps an all-empty-string tuple to null", () => {
      expect(normalizeClearedRangeValue(["", ""])).toBeNull();
    });

    it("maps a mixed nullish and empty-string tuple to null", () => {
      expect(normalizeClearedRangeValue([undefined, ""])).toBeNull();
    });

    it("preserves a populated range tuple", () => {
      const range: [string, string] = ["2026-01-01", "2026-01-31"];

      expect(normalizeClearedRangeValue(range)).toBe(range);
    });

    it("preserves a partial range when one bound is populated", () => {
      const partial: [string, null] = ["2026-01-01", null];

      expect(normalizeClearedRangeValue(partial)).toBe(partial);
    });
  });
});
