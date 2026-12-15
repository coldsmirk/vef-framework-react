import type { FC } from "react";

import type { CheckboxField, FieldComponentProps } from "../../types";

import { css } from "@emotion/react";
import { globalCssVars } from "@vef-framework-react/components";
import Checkbox from "antd-mobile/es/components/checkbox";

import { FieldShell } from "../../render/parts/field-shell";
import { booleanCaption } from "../boolean-caption";

const controlRowCss = css({
  display: "flex",
  alignItems: "center",
  minHeight: globalCssVars.controlHeight
});

/**
 * Mobile renderer for the single checkbox, mirroring the PC `CheckboxInput`
 * (`components/checkbox-field/index.tsx`): the label in the shared
 * {@link FieldShell} label slot, the box with its caption — or the state words
 * 是 / 否 — in the control slot. antd-mobile's `Checkbox` forwards `id` to its
 * native input, so the shell's `<label for>` names it.
 */
export const MobileCheckbox: FC<FieldComponentProps<CheckboxField, boolean>> = ({
  disabled,
  domId,
  errors,
  field,
  labelPosition,
  required,
  value,
  onChange
}) => {
  const checked = value === true;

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
        <Checkbox checked={checked} disabled={disabled} id={domId} onChange={onChange}>
          {booleanCaption(field.text, checked)}
        </Checkbox>
      </div>
    </FieldShell>
  );
};
