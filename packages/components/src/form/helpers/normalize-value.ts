import type { MaybeNullish } from "@vef-framework-react/shared";

import { isArray, isEmpty } from "@vef-framework-react/shared";

/**
 * Normalize an interactive clear from `undefined` to explicit `null` so the
 * cleared field serializes in JSON (`null`) instead of being dropped like an
 * omitted field under CRUD JSON Merge Patch semantics. Falsy values (`0`,
 * `false`, `""`, `[]`) are preserved verbatim.
 */
export function normalizeClearedValue<T>(value: MaybeNullish<T>): T | null {
  return value === undefined ? null : value;
}

/**
 * Normalize text-control input values: empty strings (and `undefined` from
 * `allowClear`) become `null` by default, or `""` when `preserveEmptyString`
 * is enabled. Never returns `undefined`.
 */
export function normalizeTextFieldValue(
  input: MaybeNullish<string>,
  preserveEmptyString = false
): string | null {
  const text = input ?? "";

  if (preserveEmptyString) {
    return text;
  }

  return isEmpty(text) ? null : text;
}

/**
 * Normalize range-picker values (`DateRangePicker` / `TimeRangePicker`): clears
 * to `null` whenever the range is nullish or every slot is empty (`[null, null]`
 * or `["", ""]`). Partial ranges with one populated bound are preserved.
 */
export function normalizeClearedRangeValue<T>(value: MaybeNullish<T>): T | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (isArray(value) && value.every(item => item === null || item === undefined || item === "")) {
    return null;
  }

  return value;
}
