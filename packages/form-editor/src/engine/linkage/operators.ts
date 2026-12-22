import type { EvaluationContext, LinkageConditionLeaf, LinkageOperator } from "../../types";

import { isNullish } from "@vef-framework-react/shared";

import { exhaustive } from "../assert-never";
import { resolveLeafSourceValue } from "./scope";

/**
 * The full set of supported leaf operators, in display order. Mirrors the
 * union `LinkageOperator` and is used both by the editor UI (to render the
 * operator dropdown) and the validator (to reject unknown operators in
 * externally-supplied schemas).
 */
export const LINKAGE_OPERATORS: readonly LinkageOperator[] = [
  "eq",
  "ne",
  "gt",
  "lt",
  "gte",
  "lte",
  "contains",
  "empty",
  "notEmpty"
];

/**
 * What each operator reads as in the designer and in validation messages.
 */
export const LINKAGE_OPERATOR_LABELS: Readonly<Record<LinkageOperator, string>> = {
  eq: "等于",
  ne: "不等于",
  gt: "大于",
  lt: "小于",
  gte: "大于等于",
  lte: "小于等于",
  contains: "包含",
  empty: "为空",
  notEmpty: "不为空"
};

/**
 * Whether `operator` compares against a value; `empty` / `notEmpty` do not.
 */
export function operatorNeedsValue(operator: LinkageOperator): boolean {
  return operator !== "empty" && operator !== "notEmpty";
}

/**
 * True when a value is considered "empty" for linkage purposes — covers
 * the typical user-facing notion of empty (nullish / blank string / `[]`).
 * Numbers (including `0`), booleans, and non-empty objects are NOT empty. An
 * array counts as empty when it holds no meaningful entry, so a date range
 * cleared to `["", ""]` is treated the same as an unset `[]` by `required` and
 * the `empty` / `notEmpty` operators.
 *
 * Lockstep pair: the Go approval backend's `isEmptyFormValue`
 * (`internal/approval/service/validation.go`). Strings are TRIMMED on both
 * sides, so a whitespace-only value fails `required` here instead of passing
 * the client and bouncing off the server with no inline error. Deliberate
 * residual asymmetry: arrays here are empty when every element is empty
 * (recursive), Go uses `len == 0` — the client is intentionally STRICTER
 * (client-side strictness is safe; the server accepts more).
 */
export function isEmptyRuntimeValue(value: unknown): boolean {
  if (isNullish(value)) {
    return true;
  }

  if (typeof value === "string") {
    return value.trim().length === 0;
  }

  if (Array.isArray(value)) {
    return value.every(item => isEmptyRuntimeValue(item));
  }

  return false;
}

/**
 * Evaluates a leaf condition against the current form values (or, for a
 * `$`-rooted source path, the evaluation context — see
 * {@link resolveLeafSourceValue}). Operators fall back to `false` rather than
 * throw when the source value is of an unexpected type, so a malformed
 * condition can never crash the renderer.
 */
export function matchLeaf(
  leaf: LinkageConditionLeaf,
  values: Record<string, unknown>,
  context?: EvaluationContext
): boolean {
  const sourceValue = resolveLeafSourceValue(leaf.sourceKey, values, context);
  const expectedValue = leaf.value;

  switch (leaf.operator) {
    case "eq": { return areComparableValuesEqual(sourceValue, expectedValue); }

    case "ne": { return !areComparableValuesEqual(sourceValue, expectedValue); }

    case "gt": { return matchesOrder(sourceValue, expectedValue, order => order > 0); }

    case "lt": { return matchesOrder(sourceValue, expectedValue, order => order < 0); }

    case "gte": { return matchesOrder(sourceValue, expectedValue, order => order >= 0); }

    case "lte": { return matchesOrder(sourceValue, expectedValue, order => order <= 0); }

    case "contains": { return containsValue(sourceValue, expectedValue); }

    case "empty": { return isEmptyRuntimeValue(sourceValue); }

    case "notEmpty": { return !isEmptyRuntimeValue(sourceValue); }

    default: {
      // An out-of-contract operator (unvalidated host schema) never matches —
      // the compile-time check keeps the switch exhaustive over the union.
      exhaustive(leaf.operator);
      return false;
    }
  }
}

/**
 * Loose equality for `eq` / `ne`: `Object.is` identity first (which also makes
 * `NaN` equal to itself), then string-coerced comparison for primitives so the
 * editor's string-typed condition values match numeric field values
 * (`"5"` eq `5`). An array or object source NEVER compares equal — there is no
 * meaningful single-value identity for them here, so `eq` is false and `ne` is
 * true; `contains` is the operator for array membership.
 */
function areComparableValuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) {
    return true;
  }

  if (isNullish(left) || isNullish(right)) {
    return false;
  }

  if (typeof left === "object" || typeof right === "object") {
    return false;
  }

  return String(left) === String(right);
}

/**
 * The date and time texts the date controls hold, at any granularity: `YYYY`,
 * `YYYY-Qn`, `YYYY-MM`, `YYYY-MM-DD` and `YYYY-MM-DD HH:mm:ss`. Text of this
 * form sorts chronologically.
 */
const TEMPORAL_TEXT_PATTERN = /^\d{4}(?:-(?:Q[1-4]|\d{2}(?:-\d{2}(?: \d{2}:\d{2}(?::\d{2})?)?)?))?$/;

export function isTemporalText(value: unknown): value is string {
  return typeof value === "string" && TEMPORAL_TEXT_PATTERN.test(value);
}

/**
 * Whether the ordering operators can place `value` on the number line.
 */
export function isNumericValue(value: unknown): boolean {
  return !isEmptyRuntimeValue(value) && Number.isFinite(Number(value));
}

/**
 * Ordered comparison for `gt` / `lt` / `gte` / `lte`: numerically when both
 * sides are numbers (`"10"` > `"9"`), chronologically when both are the texts a
 * date control holds. Anything else has no order and never matches.
 *
 * Lockstep pair: the Go approval backend's `compareOrdered`
 * (`internal/approval/strategy/condition.go`), which orders ISO dates as text.
 */
function matchesOrder(left: unknown, right: unknown, accepts: (order: number) => boolean): boolean {
  // An empty / unset operand must not coerce to 0 (`Number(null) === 0`,
  // `Number("") === 0`). On the source side that would make an empty field
  // satisfy `gte 0`; on the expected side an unfilled condition (`gt` with no
  // value) would behave as `gt 0`. Both fall back to no-match, mirroring
  // `containsValue`'s empty-expected guard so the empty-value contract stays
  // uniform across leaf operators.
  if (isEmptyRuntimeValue(left) || isEmptyRuntimeValue(right)) {
    return false;
  }

  if (isNumericValue(left) && isNumericValue(right)) {
    return accepts(Number(left) - Number(right));
  }

  if (isTemporalText(left) && isTemporalText(right)) {
    return accepts(left === right ? 0 : left > right ? 1 : -1);
  }

  return false;
}

function containsValue(sourceValue: unknown, expectedValue: unknown): boolean {
  // A `contains` leaf with no configured value must not match everything
  // (`"anything".includes("")` is always true); treat empty expected as no match.
  if (isEmptyRuntimeValue(expectedValue)) {
    return false;
  }

  if (typeof sourceValue === "string") {
    return sourceValue.includes(String(expectedValue));
  }

  if (Array.isArray(sourceValue)) {
    return sourceValue.some(item => areComparableValuesEqual(item, expectedValue));
  }

  return false;
}
