import type { FC } from "react";

import type { CheckboxField, FieldComponentProps, FieldDefinition, PropertiesDescriptor } from "../../types";

import { css } from "@emotion/react";
import { Checkbox, globalCssVars } from "@vef-framework-react/components";

import { CellFieldFrame, FieldShell, useFieldCell } from "../../render/parts/field-shell";
import { defineFieldDefinition, definePropertyEntry } from "../../types";
import { booleanCaption } from "../boolean-caption";

/**
 * Holds the box at an input's height, so beside a side label, or in a grid row
 * next to text inputs, it lines up with them instead of riding high.
 */
const controlRowCss = css({
  display: "flex",
  alignItems: "center",
  minHeight: globalCssVars.controlHeight
});

/**
 * Renderer for the single checkbox: the field's label in the shared label
 * column like every other field, and the box with its caption — or, without
 * one, the state words 是 / 否. Inside a detail-table cell the column header is
 * the label, so the box shows only an explicit caption.
 */
export const CheckboxInput: FC<FieldComponentProps<CheckboxField, boolean>> = ({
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
  const checked = value === true;

  if (cell !== null) {
    return (
      <CellFieldFrame outlined errors={errors}>
        <Checkbox
          aria-labelledby={field.text === undefined ? cell.labelId : undefined}
          checked={checked}
          disabled={disabled}
          id={domId}
          onChange={event => onChange(event.target.checked)}
        >
          {field.text}
        </Checkbox>
      </CellFieldFrame>
    );
  }

  return (
    <FieldShell
      domId={domId}
      errors={errors}
      helperText={field.helperText}
      label={field.label ?? "勾选框"}
      labelPosition={field.labelPosition ?? labelPosition}
      required={required ?? field.validate?.required}
    >
      <div css={controlRowCss}>
        <Checkbox
          checked={checked}
          disabled={disabled}
          id={domId}
          onChange={event => onChange(event.target.checked)}
        >
          {booleanCaption(field.text, checked)}
        </Checkbox>
      </div>
    </FieldShell>
  );
};

const checkboxProperties: PropertiesDescriptor = [
  {
    id: "general",
    label: "通用",
    tab: "props",
    entries: [
      definePropertyEntry<CheckboxField, string | undefined>({
        id: "label",
        label: "标签",
        type: "text",
        read: field => field.label,
        write: (field, label) => { return { ...field, label }; }
      }),
      definePropertyEntry<CheckboxField, string | undefined>({
        id: "text",
        label: "勾选说明",
        type: "text",
        placeholder: "如 我已阅读并同意；留空显示是 / 否",
        read: field => field.text,
        write: (field, text) => { return { ...field, text }; }
      }),
      definePropertyEntry<CheckboxField, string | undefined>({
        id: "helperText",
        label: "帮助文字",
        type: "text",
        placeholder: "可选 — 字段下方提示",
        read: field => field.helperText,
        write: (field, helperText) => { return { ...field, helperText }; }
      })
    ]
  },
  {
    id: "validation",
    label: "基础",
    tab: "validation",
    entries: [
      definePropertyEntry<CheckboxField, boolean | undefined>({
        // Not the shared `required`: "must be ticked" is a different demand
        // from "must be filled in", so a type switch must not carry one over
        // as the other.
        id: "mustCheck",
        label: "必须勾选",
        type: "checkbox",
        read: field => field.validate?.required,
        write: (field, required) => { return { ...field, validate: { ...field.validate, required: required === true } }; }
      })
    ]
  }
];

export const checkboxFieldDefinition: FieldDefinition = defineFieldDefinition<CheckboxField, boolean>({
  config: {
    type: "checkbox",
    name: "勾选框",
    group: "selection",
    keyed: true,
    icon: "square-check",
    create: () => {
      return { type: "checkbox", label: "勾选框" };
    }
  },
  Component: CheckboxInput,
  properties: checkboxProperties
});
