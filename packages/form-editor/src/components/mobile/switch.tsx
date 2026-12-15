import type { FC } from "react";

import type { FieldComponentProps, SwitchField } from "../../types";

import { css } from "@emotion/react";
import { globalCssVars } from "@vef-framework-react/components";
import Switch from "antd-mobile/es/components/switch";

import { FieldShell } from "../../render/parts/field-shell";

const controlRowCss = css({
  display: "flex",
  alignItems: "center",
  minHeight: globalCssVars.controlHeight
});

/**
 * Mobile renderer for the switch. Stores the same `boolean` value and mirrors
 * the PC `SwitchInput` layout (`components/switch-field/index.tsx`): the label
 * in the shared {@link FieldShell} label slot, the toggle in the control slot.
 *
 * antd-mobile's `Switch` renders a `role="switch"` element with no labelable
 * `id`, so `<label for>` cannot reach it: the shell labels a group around it
 * instead, and the control carries its own `aria-label` — `aria-checked` alone
 * is a STATE, and without a name a reader announces every switch on the form
 * identically.
 */
export const MobileSwitch: FC<FieldComponentProps<SwitchField, boolean>> = ({
  disabled,
  domId,
  errors,
  field,
  labelPosition,
  required,
  value,
  onChange
}) => {
  const label = field.label ?? "开关";

  return (
    <FieldShell
      domId={domId}
      errors={errors}
      helperText={field.helperText}
      label={label}
      labelledBy="group"
      labelPosition={field.labelPosition ?? labelPosition}
      required={required}
    >
      <div css={controlRowCss}>
        <Switch
          aria-label={label}
          aria-required={required}
          checked={value === true}
          checkedText={field.onText}
          disabled={disabled}
          uncheckedText={field.offText}
          onChange={onChange}
        />
      </div>
    </FieldShell>
  );
};
