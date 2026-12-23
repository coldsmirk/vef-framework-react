import type { FormFieldDefinition } from "@vef-framework-react/approval-flow-editor";

import type { ConversionFailure } from "../../../types";

import { Stack, Text } from "@vef-framework-react/components";

/**
 * The label of every field by the key a conversion names it with: the field's
 * own, or `<table>.<column>` for a detail-table column. A later list wins.
 */
export function fieldLabels(...lists: Array<FormFieldDefinition[] | null | undefined>): Map<string, string> {
  const labels = new Map<string, string>();
  const fields = lists.flatMap(list => list ?? []);

  for (const field of fields) {
    labels.set(field.key, field.label);

    const columns = field.columns ?? [];

    for (const column of columns) {
      labels.set(`${field.key}.${column.key}`, `${field.label} / ${column.label}`);
    }
  }

  return labels;
}

/**
 * The values that do not fit their column, a line per field with a few
 * samples.
 */
export function ConversionFailureList({ failures, labels }: { failures: ConversionFailure[]; labels: Map<string, string> }) {
  return (
    <Stack gap={4}>
      {failures.map(failure => (
        <Text key={failure.key}>
          {`${labels.get(failure.key) ?? failure.key}：${failure.count} 条，例如 `}
          {(failure.samples ?? []).slice(0, 3).map(sample => `${sample.instanceNo}（${JSON.stringify(sample.value)}）`).join("、")}
        </Text>
      ))}
    </Stack>
  );
}
