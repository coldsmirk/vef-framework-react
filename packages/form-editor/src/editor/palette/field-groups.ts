import type { FieldDefinition, FieldGroup } from "../../types";

/**
 * Display label for each palette category. Sourced from the prototype
 * design's monochromatic Chinese-first wording.
 */
export const FIELD_GROUP_LABELS: Record<FieldGroup, string> = {
  "basic-input": "基础输入",
  selection: "选择项",
  "date-file": "日期 & 文件",
  container: "容器布局",
  action: "操作",
  presentation: "展示"
};

/**
 * Display order in the palette. Categories absent from the registry are
 * filtered out by the panel — adding a new field that targets a previously
 * empty group makes that group appear automatically.
 */
export const FIELD_GROUP_ORDER: readonly FieldGroup[] = [
  "basic-input",
  "selection",
  "date-file",
  "container",
  "action",
  "presentation"
];

/**
 * Group field definitions by their `config.group`, in {@link FIELD_GROUP_ORDER},
 * so every surface listing controls shows them the way the palette does.
 */
export function groupDefinitions(
  definitions: readonly FieldDefinition[]
): Array<[FieldGroup, FieldDefinition[]]> {
  const buckets = new Map<FieldGroup, FieldDefinition[]>();

  for (const definition of definitions) {
    const { group } = definition.config;
    const bucket = buckets.get(group) ?? [];

    bucket.push(definition);
    buckets.set(group, bucket);
  }

  return FIELD_GROUP_ORDER
    .filter(group => buckets.has(group))
    .map(group => [group, buckets.get(group) as FieldDefinition[]]);
}
