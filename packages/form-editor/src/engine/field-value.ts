import type { DateGranularity } from "@vef-framework-react/shared";

import type { FieldOption } from "../types";
import type { WritableTargetField } from "./linkage/validator";

import {
  DEFAULT_DATETIME_FORMAT,
  formatDate,
  formatDateByGranularity,
  isValidDateByGranularity,
  parseDate,
  tryParseDateByGranularity
} from "@vef-framework-react/shared";

import { exhaustive } from "./assert-never";
import { selectableOptionsForField } from "./options";

const DATETIME_INPUT_PATTERN
  = /^(?<year>\d{4})[-/.](?<month>\d{2})[-/.](?<day>\d{2})[ T](?<hour>\d{2}):(?<minute>\d{2})(?::(?<second>\d{2}))?(?:\.\d+)?(?<tz>Z|[+-]\d{2}:?\d{2})?$/;

const DAY_INPUT_PATTERN = /^(?<year>\d{4})[-/.](?<month>\d{2})[-/.](?<day>\d{2})$/;

const MONTH_INPUT_PATTERN = /^(?<year>\d{4})[-/.](?<month>\d{2})$/;

/**
 * Normalize an arbitrary runtime value (literal, reference, expression, or API
 * response field) into the canonical value shape accepted by the target widget
 * and Go's `validateFormField`. Un-normalizable values and broken references
 * (`undefined` / `null`) resolve to the field's empty value, clearing the target
 * cleanly.
 */
export function normalizeFieldValue(
  field: WritableTargetField,
  value: unknown,
  knownOptions?: readonly FieldOption[]
): unknown {
  switch (field.type) {
    case "textfield": {
      return normalizeTextValue(value);
    }

    case "textarea": {
      return normalizeTextValue(value);
    }

    case "code-editor": {
      return normalizeTextValue(value);
    }

    case "number": {
      return normalizeNumberValue(value);
    }

    case "switch": {
      return normalizeBooleanValue(value);
    }

    case "checkbox": {
      return normalizeBooleanValue(value);
    }

    case "date": {
      return normalizeDateValue(value, field.granularity ?? "day");
    }

    case "datetime": {
      return normalizeDatetimeValue(value);
    }

    case "daterange": {
      return normalizeDateRangeValue(value, field.granularity ?? "day");
    }

    case "select": {
      return normalizeSingleOptionValue(
        value,
        knownOptions === undefined ? undefined : selectableOptionsForField(field, knownOptions)
      );
    }

    case "radio": {
      return normalizeSingleOptionValue(
        value,
        knownOptions === undefined ? undefined : selectableOptionsForField(field, knownOptions)
      );
    }

    case "tree-select": {
      return normalizeSingleOptionValue(
        value,
        knownOptions === undefined ? undefined : selectableOptionsForField(field, knownOptions)
      );
    }

    case "multi-select": {
      return normalizeMultiOptionValue(
        value,
        knownOptions === undefined ? undefined : selectableOptionsForField(field, knownOptions)
      );
    }

    case "checkbox-group": {
      return normalizeMultiOptionValue(
        value,
        knownOptions === undefined ? undefined : selectableOptionsForField(field, knownOptions)
      );
    }

    case "tree-multi-select": {
      return normalizeMultiOptionValue(
        value,
        knownOptions === undefined ? undefined : selectableOptionsForField(field, knownOptions)
      );
    }

    default: {
      exhaustive(field);

      return value;
    }
  }
}

function normalizeTextValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }

  if (typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }

  return "";
}

function normalizeNumberValue(value: unknown): number | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();

    if (trimmed.length === 0) {
      return undefined;
    }

    const parsed = Number(trimmed);

    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function normalizeBooleanValue(value: unknown): boolean {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return value === 1;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();

    return normalized === "true" || normalized === "1";
  }

  return false;
}

/**
 * Parse a structured datetime string strictly — rejecting non-calendar dates
 * (e.g. `2026-02-29`), out-of-range clock components, and arbitrary prose that
 * `new Date()` / bare `dayjs()` would coerce. Returns either a timezone-adjusted
 * local `Date` (when a timezone offset was present) or the validated local parts.
 */
function parseStrictDatetime(
  raw: string
): { kind: "zoned"; date: Date } | { kind: "local"; dateStr: string; timeStr: string } | null {
  const match = DATETIME_INPUT_PATTERN.exec(raw);

  if (!match?.groups) {
    return null;
  }

  const {
    day,
    hour,
    minute,
    month,
    second = "00",
    tz,
    year
  } = match.groups;

  if (!year || !month || !day || !hour || !minute) {
    return null;
  }

  const dateStr = `${year}-${month}-${day}`;

  if (tryParseDateByGranularity(dateStr, "day") === null) {
    return null;
  }

  const h = Number(hour);
  const m = Number(minute);
  const s = Number(second);

  if (h > 23 || m > 59 || s > 59) {
    return null;
  }

  if (tz) {
    const normalizedTz = tz === "Z" || tz.includes(":") ? tz : `${tz.slice(0, 3)}:${tz.slice(3)}`;
    const date = new Date(`${dateStr}T${hour}:${minute}:${second}${normalizedTz}`);

    return Number.isNaN(date.getTime()) ? null : { kind: "zoned", date };
  }

  return {
    kind: "local",
    dateStr,
    timeStr: `${hour}:${minute}:${second}`
  };
}

/**
 * Normalize a date input strictly to `granularity`'s canonical format without
 * fabricating finer precision from a coarser input (e.g. `"2026"` or `"2026-05"`
 * will not invent day `01` for a `"day"` field).
 */
function normalizeDateValue(value: unknown, granularity: DateGranularity): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : formatDateByGranularity(value, granularity);
  }

  if (typeof value !== "string") {
    return "";
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return "";
  }

  if (isValidDateByGranularity(trimmed, granularity)) {
    return trimmed;
  }

  // 1. Datetime input (finest precision — projects onto any granularity).
  const datetime = parseStrictDatetime(trimmed);

  if (datetime !== null) {
    if (datetime.kind === "zoned") {
      return formatDateByGranularity(datetime.date, granularity);
    }

    const parsedDay = tryParseDateByGranularity(datetime.dateStr, "day");

    return parsedDay === null ? "" : formatDateByGranularity(parsedDay, granularity);
  }

  // 2. Full calendar day (projects onto day / month / quarter / year).
  const dayMatch = DAY_INPUT_PATTERN.exec(trimmed);

  if (dayMatch?.groups?.year && dayMatch.groups.month && dayMatch.groups.day) {
    const parsedDay = tryParseDateByGranularity(
      `${dayMatch.groups.year}-${dayMatch.groups.month}-${dayMatch.groups.day}`,
      "day"
    );

    return parsedDay === null ? "" : formatDateByGranularity(parsedDay, granularity);
  }

  // 3. Year-month (projects onto month / quarter / year, never day).
  if (granularity !== "day") {
    const monthMatch = MONTH_INPUT_PATTERN.exec(trimmed);

    if (monthMatch?.groups?.year && monthMatch.groups.month) {
      const parsedMonth = tryParseDateByGranularity(`${monthMatch.groups.year}-${monthMatch.groups.month}`, "month");

      return parsedMonth === null ? "" : formatDateByGranularity(parsedMonth, granularity);
    }
  }

  // 4. Year-quarter (projects onto quarter / year, never month or day).
  if (granularity === "quarter" || granularity === "year") {
    const parsedQuarter = tryParseDateByGranularity(trimmed, "quarter");

    if (parsedQuarter !== null) {
      return formatDateByGranularity(parsedQuarter, granularity);
    }
  }

  return "";
}

function normalizeDatetimeValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : formatDate(parseDate(value), DEFAULT_DATETIME_FORMAT);
  }

  if (typeof value !== "string") {
    return "";
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return "";
  }

  const parsed = parseStrictDatetime(trimmed);

  if (parsed === null) {
    return "";
  }

  return parsed.kind === "zoned"
    ? formatDate(parseDate(parsed.date), DEFAULT_DATETIME_FORMAT)
    : `${parsed.dateStr} ${parsed.timeStr}`;
}

function normalizeDateRangeValue(value: unknown, granularity: DateGranularity): string[] {
  if (!Array.isArray(value) || value.length !== 2) {
    return [];
  }

  const start = normalizeDateValue(value[0], granularity);
  const end = normalizeDateValue(value[1], granularity);

  if (start.length === 0 || end.length === 0 || start > end) {
    return [];
  }

  return [start, end];
}

function isOptionScalar(value: unknown): value is string | number {
  return (typeof value === "string" && value.length > 0)
    || (typeof value === "number" && Number.isFinite(value));
}

function normalizeSingleOptionValue(
  value: unknown,
  knownOptions: readonly FieldOption[] | undefined
): string | number {
  if (!isOptionScalar(value)) {
    return "";
  }

  if (knownOptions !== undefined && knownOptions.length > 0) {
    const needle = String(value);
    const matched = knownOptions.find(option => String(option.value) === needle);

    return matched === undefined ? "" : matched.value;
  }

  return value;
}

function normalizeMultiOptionValue(
  value: unknown,
  knownOptions: readonly FieldOption[] | undefined
): Array<string | number> {
  if (!Array.isArray(value)) {
    return [];
  }

  const hasKnownOptions = knownOptions !== undefined && knownOptions.length > 0;
  const seen = new Set<string>();
  const result: Array<string | number> = [];

  for (const item of value) {
    if (!isOptionScalar(item)) {
      continue;
    }

    let resolved: string | number;

    if (hasKnownOptions) {
      const needle = String(item);
      const matched = knownOptions.find(option => String(option.value) === needle);

      if (matched === undefined) {
        continue;
      }

      resolved = matched.value;
    } else {
      resolved = item;
    }

    const dedupeKey = String(resolved);

    if (!seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      result.push(resolved);
    }
  }

  return result;
}
