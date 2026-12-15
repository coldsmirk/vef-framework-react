import type { FC } from "react";

import type { FieldComponentProps, FieldDefinition, PropertiesDescriptor, SwitchField } from "../../types";

import { css } from "@emotion/react";
import { globalCssVars, Switch } from "@vef-framework-react/components";

import { CellFieldFrame, FieldShell, useFieldCell } from "../../render/parts/field-shell";
import { defineFieldDefinition, definePropertyEntry } from "../../types";

/**
 * Holds the toggle at an input's height, so beside a side label, or in a grid
 * row next to text inputs, it lines up with them instead of riding high.
 */
const controlRowCss = css({
  display: "flex",
  alignItems: "center",
  minHeight: globalCssVars.controlHeight
});

/**
 * Renderer for the switch: the field's label in the shared label column like
 * every other field (top / left / right, from the field or the form), the
 * toggle in the control slot. `required` only arrives from a `require` linkage
 * or a `required` field permission — a switch has no static required toggle —
 * and the shell's marker tracks it like any other field's.
 */
const SwitchInput: FC<FieldComponentProps<SwitchField, boolean>> = ({
  disabled,
  domId,
  errors,
  field,
  labelPosition,
  required,
  value,
  onChange
}) => {
  const cell = useFieldCell();
  const control = (
    <Switch
      aria-labelledby={cell?.labelId}
      checked={value === true}
      checkedChildren={field.onText}
      disabled={disabled}
      id={domId}
      size={field.size}
      unCheckedChildren={field.offText}
      onChange={next => onChange(next)}
    />
  );

  if (cell !== null) {
    return <CellFieldFrame outlined errors={errors}>{control}</CellFieldFrame>;
  }

  return (
    <FieldShell
      domId={domId}
      errors={errors}
      helperText={field.helperText}
      label={field.label ?? "开关"}
      labelPosition={field.labelPosition ?? labelPosition}
      required={required}
    >
      <div css={controlRowCss}>{control}</div>
    </FieldShell>
  );
};

const switchProperties: PropertiesDescriptor = [
  {
    id: "general",
    label: "通用",
    tab: "props",
    entries: [
      definePropertyEntry<SwitchField, string | undefined>({
        id: "label",
        label: "标签",
        type: "text",
        read: field => field.label,
        write: (field, label) => {
          return { ...field, label };
        }
      }),
      definePropertyEntry<SwitchField, string | undefined>({
        id: "helperText",
        label: "帮助文字",
        type: "text",
        read: field => field.helperText,
        write: (field, helperText) => {
          return { ...field, helperText };
        }
      })
    ]
  },
  {
    id: "appearance",
    label: "外观",
    tab: "props",
    entries: [
      definePropertyEntry<SwitchField, string | undefined>({
        id: "onText",
        label: "开启文字",
        type: "text",
        placeholder: "如 开",
        read: field => field.onText,
        write: (field, onText) => {
          return { ...field, onText };
        }
      }),
      definePropertyEntry<SwitchField, string | undefined>({
        id: "offText",
        label: "关闭文字",
        type: "text",
        placeholder: "如 关",
        read: field => field.offText,
        write: (field, offText) => {
          return { ...field, offText };
        }
      }),
      definePropertyEntry<SwitchField, "default" | "small" | undefined>({
        id: "size",
        label: "尺寸",
        type: "select",
        options: [
          { value: "default", label: "默认" },
          { value: "small", label: "小" }
        ],
        read: field => field.size,
        write: (field, size) => {
          return { ...field, size };
        }
      })
    ]
  }
];

export const switchFieldDefinition: FieldDefinition = defineFieldDefinition<SwitchField, boolean>({
  config: {
    type: "switch",
    name: "开关",
    group: "selection",
    keyed: true,
    icon: "toggle-left",
    create: () => {
      return { type: "switch", label: "开关" };
    }
  },
  Component: SwitchInput,
  properties: switchProperties
});
