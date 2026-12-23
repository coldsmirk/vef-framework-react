import type { FormFieldDefinition } from "@vef-framework-react/approval-flow-editor";
import type { FormSchema } from "@vef-framework-react/form-editor";

import type { ColumnShape, FieldMigration, FormMigrationChange, FormMigrationPreview, RetiredFormField } from "../../../types";

import { walkNodes } from "@vef-framework-react/form-editor";

/**
 * How a migration row derives its value. Each preset only writes an
 * expression; the backend knows nothing of presets.
 */
export type ConversionPreset = "none" | "text_to_date" | "text_to_number" | "to_text" | "value_map" | "clear" | "custom";

/**
 * One editable line of the migration dialog: the rule of one target key.
 */
export interface MigrationRow {
  /**
   * The target field, or `<table>.<column>`.
   */
  key: string;
  /**
   * The removed field (or source column) this one takes its values from.
   */
  from?: string;
  preset: ConversionPreset;
  /**
   * The date format of `text_to_date`, written with YYYY / MM / DD / HH / mm / ss.
   */
  dateFormat: string;
  /**
   * The old → new value pairs of `value_map`, one `old=new` per line.
   */
  valueMapText: string;
  /**
   * The hand-written expression of `custom`.
   */
  expression: string;
  /**
   * What a failed conversion writes; empty writes NULL.
   */
  defaultText: string;
}

export function emptyRow(key: string): MigrationRow {
  return {
    key,
    preset: "none",
    dateFormat: "YYYY-MM-DD",
    valueMapText: "",
    expression: "",
    defaultText: ""
  };
}

/**
 * Whether saving a design needs the user's word on its data: a field is
 * removed (perhaps renamed) or a column changes type. Adding a field, or
 * restoring one in the type its column has, never does.
 */
export function needsMigrationDialog(preview: FormMigrationPreview): boolean {
  return Boolean(preview.baseVersionId)
    && preview.changes.some(change => (change.change !== "added" && change.change !== "restored") || change.isRuleRequired);
}

/**
 * The key path of every keyed node of a schema's PC presentation by node id:
 * `key` for a field of the form, `<table>.<column>` inside a detail table.
 */
export function keysByNodeId(schema: FormSchema | null | undefined): Map<string, string> {
  const keys = new Map<string, string>();

  if (!schema) {
    return keys;
  }

  walkNodes(schema.presentations.pc, (node, scope) => {
    if ("key" in node && typeof node.key === "string" && node.key !== "") {
      keys.set(node.id, [...scope, node.key].join("."));
    }
  });

  return keys;
}

/**
 * Pairs added keys with removed ones that are the same designer node — a
 * field whose key was edited keeps its node id — as renames: target key →
 * source key. A column pairs only within its table, or within the table the
 * preview already reads it from, and reads the source column's own key. The
 * columns of a renamed table are diffed only once the preview reads it from
 * its source, so they pair on the preview after the table's rename.
 */
export function suggestRenames(
  base: FormSchema | null | undefined,
  draft: FormSchema | null | undefined,
  changes: FormMigrationChange[]
): Record<string, string> {
  const before = keysByNodeId(base);
  const after = keysByNodeId(draft);
  const added = new Set(changes.filter(change => change.change === "added").map(change => change.key));
  const removed = new Set(changes.filter(change => change.change === "removed").map(change => change.key));
  const tableSources = new Map(
    changes
      .filter(change => change.change === "renamed" && !change.key.includes("."))
      .map(change => [change.key, change.from])
  );
  const renames: Record<string, string> = {};

  for (const [id, target] of after) {
    const source = before.get(id);

    if (source === undefined || source === target || !added.has(target)) {
      continue;
    }

    const [targetTable, targetColumn] = splitKey(target);
    const [sourceTable, sourceColumn] = splitKey(source);

    if (targetColumn === undefined && sourceColumn === undefined && removed.has(source)) {
      renames[target] = source;
    } else if (targetColumn !== undefined && sourceColumn !== undefined
      && (sourceTable === targetTable || tableSources.get(targetTable) === sourceTable)
      && removed.has(`${targetTable}.${sourceColumn}`)) {
      renames[target] = sourceColumn;
    }
  }

  return renames;
}

function splitKey(key: string): [string, string | undefined] {
  const dot = key.indexOf(".");

  return dot === -1 ? [key, undefined] : [key.slice(0, dot), key.slice(dot + 1)];
}

/**
 * The dialog's first rows: one per suggested rename.
 */
export function initialRows(renames: Record<string, string>): MigrationRow[] {
  return Object.entries(renames).map(([key, from]) => {
    return { ...emptyRow(key), from };
  });
}

/**
 * The keys an added one may take its values from — removed now or retired
 * before: fields of the same kind for a field (detail table for detail
 * table), columns of the same table for a column, by the key a rule's `from`
 * names.
 */
export function renameCandidates(
  key: string,
  { changes, retired }: Pick<FormMigrationPreview, "changes" | "retired">,
  baseFields: FormFieldDefinition[] | null | undefined,
  draftFields: FormFieldDefinition[] | null | undefined
): string[] {
  const isTable = (fields: FormFieldDefinition[] | null | undefined, name: string) => fields?.find(field => field.key === name)?.kind === "table";
  const [table, column] = splitKey(key);
  const gone = [
    ...changes
      .filter(change => change.change === "removed")
      .map(change => {
        return { key: change.key, isTable: isTable(baseFields, change.key) };
      }),
    ...retired
  ];

  if (column !== undefined) {
    return gone.filter(other => other.key.startsWith(`${table}.`)).map(other => other.key.slice(table.length + 1));
  }

  const targetIsTable = isTable(draftFields, key);

  return gone.filter(other => !other.key.includes(".") && other.isTable === targetIsTable).map(other => other.key);
}

/**
 * The chosen drops that still name a column which would stay: a later rename
 * may have taken the field up, or a new field its column.
 */
export function effectiveDrops(chosen: ReadonlySet<string>, { changes, retired }: Pick<FormMigrationPreview, "changes" | "retired">): string[] {
  const kept = [...changes.filter(change => change.isRetained), ...retired];

  return kept.map(item => item.key).filter(key => chosen.has(key));
}

/**
 * A retired field's label: a detail-table column's is led by its table's, as
 * the labels of the fields are.
 */
export function retiredLabel({ key, label }: RetiredFormField, labels: ReadonlyMap<string, string>): string {
  const [table, column] = splitKey(key);

  return column === undefined ? label : `${labels.get(table) ?? table} / ${label}`;
}

/**
 * The conversion from text a column type offers beside the general ones.
 */
const TYPED_PRESETS: Partial<Record<ColumnShape["type"], ConversionPreset>> = {
  date: "text_to_date",
  datetime: "text_to_date",
  integer: "text_to_number",
  decimal: "text_to_number",
  string: "to_text",
  text: "to_text"
};

/**
 * The presets that make sense for a column of the given type.
 */
export function presetsFor(after: ColumnShape | undefined): ConversionPreset[] {
  const typed = after && TYPED_PRESETS[after.type];

  return [...typed ? [typed] : [], "value_map", "clear", "custom"];
}

export const PRESET_LABELS: Record<ConversionPreset, string> = {
  none: "按原值",
  text_to_date: "文本转日期",
  text_to_number: "文本转数字",
  to_text: "转为文本",
  value_map: "值映射",
  clear: "置空",
  custom: "自定义表达式"
};

const DATE_TOKENS: Array<[RegExp, string]> = [
  [/YYYY/g, "2006"],
  [/MM/g, "01"],
  [/DD/g, "02"],
  [/HH/g, "15"],
  [/mm/g, "04"],
  [/ss/g, "05"]
];

/**
 * Renders a YYYY-MM-DD style format as the reference-time layout the backend
 * parses dates with.
 */
export function toLayout(format: string): string {
  return DATE_TOKENS.reduce((layout, [token, value]) => layout.replaceAll(token, () => value), format);
}

/**
 * The expression a row's preset writes; undefined when it carries the value
 * as it is.
 */
export function rowExpression(row: MigrationRow, after: ColumnShape | undefined): string | undefined {
  switch (row.preset) {
    case "none": {
      return undefined;
    }

    case "text_to_date": {
      return `value == nil || value == "" ? nil : date(string(value), ${JSON.stringify(toLayout(row.dateFormat))})`;
    }

    case "text_to_number": {
      return `value == nil || value == "" ? nil : ${after?.type === "integer" ? "int" : "float"}(value)`;
    }

    case "to_text": {
      return "value == nil ? nil : string(value)";
    }

    case "value_map": {
      const entries = row.valueMapText
        .split("\n")
        .map(line => line.split("="))
        .filter(parts => parts.length >= 2 && parts[0]?.trim() !== "")
        .map(([from = "", ...to]) => `${JSON.stringify(from.trim())}: ${JSON.stringify(to.join("=").trim())}`);

      return entries.length === 0 ? undefined : `value == nil ? nil : {${entries.join(", ")}}[string(value)]`;
    }

    case "clear": {
      return "nil";
    }

    case "custom": {
      return row.expression.trim() || undefined;
    }
  }
}

/**
 * Reads what the user typed as a failed conversion's value, in the column's
 * type: a number for a numeric column, true / false for a boolean one.
 */
export function parseDefault(text: string, after: ColumnShape | undefined): unknown {
  const trimmed = text.trim();

  if (trimmed === "") {
    return undefined;
  }

  if (after?.type === "integer" || after?.type === "decimal") {
    const number = Number(trimmed);

    return Number.isFinite(number) ? number : trimmed;
  }

  if (after?.type === "boolean" && (trimmed === "true" || trimmed === "false")) {
    return trimmed === "true";
  }

  return trimmed;
}

/**
 * The rules the rows say, skipping rows that carry nothing.
 */
export function toFieldMigrations(rows: MigrationRow[], changes: FormMigrationChange[]): FieldMigration[] {
  // A removed field may share its key with the field replacing it, whose
  // column the rule fills.
  const targets = changes.filter(change => change.change !== "removed");
  const shapes = new Map(targets.map(change => [change.key, change.after]));
  const rules: FieldMigration[] = [];

  for (const row of rows) {
    const after = shapes.get(row.key);
    const expr = rowExpression(row, after);
    const defaultValue = expr === undefined ? undefined : parseDefault(row.defaultText, after);

    if (row.from === undefined && expr === undefined) {
      continue;
    }

    rules.push({
      key: row.key,
      ...row.from !== undefined && { from: row.from },
      ...expr !== undefined && { expr },
      ...defaultValue !== undefined && { default: defaultValue }
    });
  }

  return rules;
}

/**
 * The keys whose type change still lacks a conversion.
 */
export function missingConversions(rows: MigrationRow[], changes: FormMigrationChange[]): string[] {
  return changes
    .filter(change => change.isRuleRequired)
    .filter(change => {
      const row = rows.find(item => item.key === change.key);

      return !row || rowExpression(row, change.after) === undefined;
    })
    .map(change => change.key);
}

export function describeShape(shape: ColumnShape | undefined): string {
  if (!shape) {
    return "-";
  }

  const names: Record<ColumnShape["type"], string> = {
    string: "文本",
    text: "长文本",
    integer: "整数",
    decimal: "小数",
    boolean: "布尔",
    date: "日期",
    datetime: "日期时间",
    json: "JSON"
  };

  if (shape.type === "string" && shape.length !== undefined && shape.length > 0) {
    return `${names.string}(${shape.length})`;
  }

  if (shape.type === "decimal" && shape.scale) {
    return `${names.decimal}(${shape.scale} 位)`;
  }

  return names[shape.type];
}
