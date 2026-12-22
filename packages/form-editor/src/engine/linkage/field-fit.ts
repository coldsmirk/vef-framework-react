import type { FormDataSource, FormField, LinkageOperator } from "../../types";
import type { WritableTargetField } from "./validator";

import { normalizeFieldValue } from "../field-value";
import { resolveStaticFieldOptions } from "../options";
import {
  isEmptyRuntimeValue,
  isNumericValue,
  isTemporalText,
  LINKAGE_OPERATORS,
  operatorNeedsValue
} from "./operators";

/**
 * What a linkage rule can do with a field, given the control it uses: which
 * comparisons mean anything, which values it can hold. The runtime degrades a
 * misfit to "never matches" or "writes empty" without a word, so the designer
 * offers only what fits and the validator points out what does not — a rule
 * typed for a control the field no longer uses, above all.
 */

const EQUALITY_OPERATORS: readonly LinkageOperator[] = ["eq", "ne"];

const NUMBER_OPERATORS: readonly LinkageOperator[] = LINKAGE_OPERATORS.filter(operator => operator !== "contains");

/**
 * A list value is matched an entry at a time.
 */
const LIST_OPERATORS: readonly LinkageOperator[] = ["contains", "empty", "notEmpty"];

/**
 * A storage key means nothing to compare with; only its presence does.
 */
const PRESENCE_OPERATORS: readonly LinkageOperator[] = ["empty", "notEmpty"];

/**
 * The controls that support only some comparisons. Text, dates and
 * single-choice controls — and any control a host registers — support all.
 */
const OPERATORS_BY_CONTROL: ReadonlyMap<string, readonly LinkageOperator[]> = new Map([
  ["number", NUMBER_OPERATORS],
  // A boolean always holds an answer, so it is never empty.
  ["switch", EQUALITY_OPERATORS],
  ["checkbox", EQUALITY_OPERATORS],
  ["multi-select", LIST_OPERATORS],
  ["checkbox-group", LIST_OPERATORS],
  ["tree-multi-select", LIST_OPERATORS],
  ["daterange", LIST_OPERATORS],
  ["upload", PRESENCE_OPERATORS]
]);

const ORDERING_OPERATORS: ReadonlySet<LinkageOperator> = new Set<LinkageOperator>(["gt", "lt", "gte", "lte"]);

/**
 * The comparisons a condition on `field` can use, in display order.
 */
export function operatorsForField(field: FormField): readonly LinkageOperator[] {
  return OPERATORS_BY_CONTROL.get(field.type) ?? LINKAGE_OPERATORS;
}

function isBooleanField(field: FormField): boolean {
  return field.type === "switch" || field.type === "checkbox";
}

function staticOptionsOf(field: FormField, dataSources: readonly FormDataSource[] | undefined) {
  return "dataSource" in field ? resolveStaticFieldOptions(field.dataSource, dataSources) : undefined;
}

function hasOrder(field: FormField, value: unknown): boolean {
  switch (field.type) {
    case "number": {
      return isNumericValue(value);
    }

    case "date": {
      return isTemporalText(value);
    }

    case "datetime": {
      return isTemporalText(value);
    }

    default: {
      return isNumericValue(value) || isTemporalText(value);
    }
  }
}

/**
 * Whether a condition comparing `field` with `value` can come out either way.
 * False when no value the control holds ever equals (or orders against)
 * `value`, which leaves the condition stuck. `operator` is one of
 * {@link operatorsForField}; an unfilled value is unfinished, not misfit.
 */
export function canMatchCondition(
  field: WritableTargetField,
  operator: LinkageOperator,
  value: unknown,
  dataSources?: readonly FormDataSource[]
): boolean {
  if (!operatorNeedsValue(operator) || isEmptyRuntimeValue(value)) {
    return true;
  }

  if (ORDERING_OPERATORS.has(operator)) {
    return hasOrder(field, value);
  }

  if (typeof value === "boolean" && !isBooleanField(field)) {
    return false;
  }

  const isList = operatorsForField(field) === LIST_OPERATORS;

  // Part of a text, so any text may occur in it.
  if (operator === "contains" && !isList) {
    return typeof value !== "object";
  }

  const candidate = field.type === "daterange" ? [value, value] : isList ? [value] : value;
  const held = normalizeFieldValue(field, candidate, staticOptionsOf(field, dataSources));
  const entry: unknown = Array.isArray(held) ? held[0] : held;

  // Equality compares texts, so a value the control would store in another
  // spelling ("2026/04/15", "5.0") never matches as written.
  return entry !== undefined && String(entry) === String(value);
}

function spellsFalse(value: unknown): boolean {
  return value === false || value === 0 || (typeof value === "string" && ["false", "0"].includes(value.trim().toLowerCase()));
}

/**
 * Whether writing the literal `value` into `field` leaves a value there. False
 * when the control cannot hold it, so the write would clear the field instead.
 * An empty literal clears the field on purpose.
 */
export function canWriteLiteral(
  field: WritableTargetField,
  value: unknown,
  dataSources?: readonly FormDataSource[]
): boolean {
  if (isEmptyRuntimeValue(value)) {
    return true;
  }

  const written = normalizeFieldValue(field, value, staticOptionsOf(field, dataSources));

  return written === false ? spellsFalse(value) : !isEmptyRuntimeValue(written);
}
