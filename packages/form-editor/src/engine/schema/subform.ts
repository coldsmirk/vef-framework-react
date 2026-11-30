import type {
  Block,
  DynamicSubformRows,
  FieldOption,
  FieldOptionSource,
  FixedRowGroupColumn,
  FixedRowGroupDisplay,
  FixedRowSource,
  FixedSubformRows,
  FormDataSource,
  KeyedFormField,
  SubformNode
} from "../../types";

import { assertNever } from "../assert-never";
import { isKeyedField } from "../keys";
import { isRecord } from "../validation";
import { isLeafField } from "./walk";

/**
 * Whether a template block may render as a column of a `table`-variant subform
 * (a keyed leaf field). Shared by the designer's drag-accept predicate, canvas
 * preview, and runtime table renderer.
 */
export function isTableColumnField(block: Block): block is KeyedFormField {
  return isLeafField(block) && isKeyedField(block);
}

/**
 * Default row key storing the snapshotted `{ value, label }` item cell on a
 * fixed-row (matrix/checklist) subform.
 */
export const DEFAULT_FIXED_ITEM_KEY = "item";

/**
 * Default column title for the read-only item column of a fixed-row subform.
 */
export const DEFAULT_FIXED_ITEM_TITLE = "检查项";

/**
 * Default row key storing the snapshotted `{ value, label }` group cell on a
 * grouped fixed-row subform.
 */
export const DEFAULT_FIXED_GROUP_KEY = "group";

/**
 * Default column title for the merged group column of a grouped fixed-row
 * subform.
 */
export const DEFAULT_FIXED_GROUP_TITLE = "分组";

/**
 * Default group display mode for a grouped fixed-row subform.
 */
export const DEFAULT_FIXED_GROUP_DISPLAY: FixedRowGroupDisplay = Object.freeze({ kind: "column" });

/**
 * Default label for a dynamic subform's add-row button.
 */
export const DEFAULT_DYNAMIC_ADD_LABEL = "新增一行";

const EMPTY_DYNAMIC_ROWS: DynamicSubformRows = Object.freeze({ mode: "dynamic" });

/**
 * Build the default single-source fixed-row configuration for a new matrix
 * table or a subform switching from dynamic to fixed mode.
 */
export function createDefaultFixedSubformRows(itemKey: string = DEFAULT_FIXED_ITEM_KEY): FixedSubformRows {
  return {
    mode: "fixed",
    item: {
      key: itemKey,
      title: DEFAULT_FIXED_ITEM_TITLE
    },
    rowSource: {
      kind: "single",
      dataSource: {
        kind: "static",
        options: [
          { label: "检查项 1", value: "item_1" },
          { label: "检查项 2", value: "item_2" }
        ]
      }
    },
    required: true
  };
}

/**
 * Narrow a subform to its fixed-row mode. Omitted `rows` is always dynamic.
 */
export function isFixedSubform(subform: SubformNode): subform is SubformNode & { rows: FixedSubformRows } {
  return subform.rows?.mode === "fixed";
}

/**
 * Narrow a fixed-row configuration to its grouped row source.
 */
export function isGroupedFixedRows(
  rows: FixedSubformRows
): rows is FixedSubformRows & { rowSource: Extract<FixedRowSource, { kind: "grouped" }> } {
  return rows.rowSource.kind === "grouped";
}

/**
 * Return the group snapshot key when `rows` is grouped, or `undefined` in
 * single-source mode.
 */
export function getFixedRowGroupKey(rows: FixedSubformRows): string | undefined {
  return rows.rowSource.kind === "grouped" ? rows.rowSource.group.key : undefined;
}

/**
 * Return every {@link FieldOptionSource} owned by a fixed-row subform (the
 * single source, or every group's source in declared order).
 */
export function getFixedRowSources(rows: FixedSubformRows): FieldOptionSource[] {
  switch (rows.rowSource.kind) {
    case "single": {
      return [rows.rowSource.dataSource];
    }

    case "grouped": {
      return rows.rowSource.groups.map(group => group.dataSource);
    }

    default: {
      return assertNever(rows.rowSource);
    }
  }
}

/**
 * Read the dynamic-row configuration of a subform, falling back to an empty
 * `{ mode: "dynamic" }` descriptor when `rows` is omitted or fixed.
 */
export function getDynamicSubformRows(subform: SubformNode): DynamicSubformRows {
  if (subform.rows === undefined || subform.rows.mode === "fixed") {
    return EMPTY_DYNAMIC_ROWS;
  }

  return subform.rows;
}

/**
 * Effective label for a dynamic subform's add-row button, falling back to
 * {@link DEFAULT_DYNAMIC_ADD_LABEL} when unset or empty.
 */
export function dynamicAddRowLabel(rows: DynamicSubformRows): string {
  return rows.addLabel && rows.addLabel.length > 0
    ? rows.addLabel
    : DEFAULT_DYNAMIC_ADD_LABEL;
}

/**
 * Effective column title for a fixed-row subform's read-only item column,
 * falling back to {@link DEFAULT_FIXED_ITEM_TITLE} when unset or empty.
 */
export function fixedRowItemTitle(rows: FixedSubformRows): string {
  return rows.item.title && rows.item.title.length > 0
    ? rows.item.title
    : DEFAULT_FIXED_ITEM_TITLE;
}

/**
 * Effective column title for a grouped fixed-row subform's merged group
 * column, falling back to {@link DEFAULT_FIXED_GROUP_TITLE} when unset or
 * empty.
 */
export function fixedRowGroupTitle(group: FixedRowGroupColumn): string {
  return group.display.kind === "column" && group.display.title && group.display.title.length > 0
    ? group.display.title
    : DEFAULT_FIXED_GROUP_TITLE;
}

/**
 * Whether a candidate item value is a valid non-empty scalar (`string` with
 * non-whitespace text, or finite `number`). Mirrors the Go backend's
 * `shared.FormatFixedRowItemValue` check.
 */
export function isValidFixedItemValue(value: unknown): value is string | number {
  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Extract the snapshotted `{ value, label }` item cell from a fixed-row record,
 * or `undefined` if the cell is missing or malformed.
 */
export function readFixedRowItem(row: unknown, itemKey: string): FieldOption | undefined {
  if (!isRecord(row) || itemKey.length === 0) {
    return undefined;
  }

  const cell = row[itemKey];

  if (!isRecord(cell) || !isValidFixedItemValue(cell.value) || typeof cell.label !== "string") {
    return undefined;
  }

  return {
    value: cell.value,
    label: cell.label
  };
}

/**
 * Extract the snapshotted `{ value, label }` group cell from a grouped
 * fixed-row record, or `undefined` if missing or malformed.
 */
export function readFixedRowGroup(row: unknown, groupKey: string): { value: string; label: string } | undefined {
  if (!isRecord(row) || groupKey.length === 0) {
    return undefined;
  }

  const cell = row[groupKey];

  if (!isRecord(cell) || typeof cell.value !== "string" || cell.value.trim().length === 0 || typeof cell.label !== "string") {
    return undefined;
  }

  return {
    value: cell.value,
    label: cell.label
  };
}

/**
 * Display label of a fixed row's item cell, falling back to an empty string
 * when absent.
 */
export function fixedRowItemLabel(row: unknown, itemKey: string): string {
  return readFixedRowItem(row, itemKey)?.label ?? "";
}

/**
 * Display label of a grouped fixed row's group cell, falling back to an empty
 * string when absent.
 */
export function fixedRowGroupLabel(row: unknown, groupKey: string): string {
  return readFixedRowGroup(row, groupKey)?.label ?? "";
}

/**
 * Synchronously resolve a single {@link FieldOptionSource} when it is backed by
 * static options (inline `static`, or `ref` pointing at a form-global `static`
 * data source). Returns `undefined` for async sources (`codeSet`, `remote`,
 * `ref`-to-`remote`, or dangling `ref`).
 */
export function resolveStaticOptionSource(
  source: FieldOptionSource,
  dataSources: readonly FormDataSource[] | undefined
): FieldOption[] | undefined {
  if (source.kind === "static") {
    return source.options;
  }

  if (source.kind === "ref") {
    const found = dataSources?.find(candidate => candidate.id === source.dataSourceId);

    if (found?.kind === "static") {
      return found.options;
    }
  }

  return undefined;
}

/**
 * One resolved fixed-row seed entry produced by
 * {@link resolveStaticFixedRowEntries}. `group` is populated in grouped mode
 * and absent in single mode.
 */
export interface FixedRowSeedEntry {
  group?: { value: string; label: string };
  item: FieldOption;
}

/**
 * Synchronously resolve every static row of a fixed-row subform in declared
 * order (group order then per-group source order in grouped mode, omitting
 * empty groups). Returns `undefined` if any backing source is async or a
 * dangling `ref`.
 */
export function resolveStaticFixedRowEntries(
  rows: FixedSubformRows,
  dataSources: readonly FormDataSource[] | undefined
): FixedRowSeedEntry[] | undefined {
  switch (rows.rowSource.kind) {
    case "single": {
      const items = resolveStaticOptionSource(rows.rowSource.dataSource, dataSources);

      return items?.map(item => {
        return { item };
      });
    }

    case "grouped": {
      const entries: FixedRowSeedEntry[] = [];

      for (const group of rows.rowSource.groups) {
        const items = resolveStaticOptionSource(group.dataSource, dataSources);

        if (items === undefined) {
          return undefined;
        }

        for (const item of items) {
          entries.push({
            group: { value: group.value, label: group.label },
            item
          });
        }
      }

      return entries;
    }

    default: {
      return assertNever(rows.rowSource);
    }
  }
}

/**
 * One contiguous run of data rows sharing the same snapshotted group value.
 * Used at render time by PC tables (`rowSpan` / group title rows), PC stacks,
 * and mobile renderers so group chrome is derived without entering form values
 * or disturbing zero-based data-row indices.
 */
export interface FixedRowGroupRun {
  group: { value: string; label: string };
  startIndex: number;
  count: number;
}

/**
 * Partition `rows` into contiguous group runs from each row's snapshotted
 * `row[groupKey]` cell. A row missing a valid group cell stands as its own
 * empty-group run of length 1 so no data row is ever dropped or re-indexed.
 */
export function buildFixedRowGroupRuns(rows: readonly unknown[], groupKey: string): FixedRowGroupRun[] {
  const runs: FixedRowGroupRun[] = [];

  for (const [index, row] of rows.entries()) {
    const cell = readFixedRowGroup(row, groupKey) ?? { value: "", label: "" };
    const previous = runs.at(-1);

    if (previous !== undefined && cell.value.length > 0 && previous.group.value === cell.value) {
      previous.count += 1;
    } else {
      runs.push({
        group: cell,
        startIndex: index,
        count: 1
      });
    }
  }

  return runs;
}
