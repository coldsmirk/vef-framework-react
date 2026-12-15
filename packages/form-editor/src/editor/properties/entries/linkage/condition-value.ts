import type { FormDataSource, FormField } from "../../../../types";

import { indexOptionsByValue, resolveStaticFieldOptions } from "../../../../engine/options";
import { coerceToString } from "../coerce";

export interface BooleanValueLabels {
  trueLabel: string;
  falseLabel: string;
}

/**
 * The words a boolean field's two values read as in the designer — a switch's
 * own on / off text where it has one, 已勾选 / 未勾选 for a checkbox — or
 * `undefined` for a field that does not hold a boolean. One source for every
 * surface that shows or picks such a value, so a summary reads the way the
 * value was picked.
 */
export function booleanValueLabels(field: FormField | undefined): BooleanValueLabels | undefined {
  switch (field?.type) {
    case "switch": {
      return {
        trueLabel: field.onText?.trim() || "开启",
        falseLabel: field.offText?.trim() || "关闭"
      };
    }

    case "checkbox": {
      return { trueLabel: "已勾选", falseLabel: "未勾选" };
    }

    default: {
      return undefined;
    }
  }
}

/**
 * A condition's comparison value as the designer reads it: a boolean in its
 * field's words, a statically known option by its label, anything else as its
 * text (empty when unset).
 */
export function describeConditionValue(
  value: unknown,
  field: FormField | undefined,
  dataSources: readonly FormDataSource[] | undefined
): string {
  const labels = booleanValueLabels(field);

  if (labels !== undefined && typeof value === "boolean") {
    return value ? labels.trueLabel : labels.falseLabel;
  }

  const source = field !== undefined && "dataSource" in field ? field.dataSource : undefined;
  const options = resolveStaticFieldOptions(source, dataSources);

  if (options !== undefined && (typeof value === "string" || typeof value === "number")) {
    const byValue = indexOptionsByValue(options);
    // Exact first; then by text, since a condition typed before its source
    // got options may hold "1" for the option valued 1.
    const option = byValue.get(value) ?? byValue.values().find(candidate => String(candidate.value) === String(value));

    if (option !== undefined) {
      return option.label;
    }
  }

  return coerceToString(value).trim();
}
