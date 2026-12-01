import type { DataOption } from "@vef-framework-react/core";
import type { MaybeNullish } from "@vef-framework-react/shared";
import type { ReactNode } from "react";

import type { FieldComponentProps } from "../..";
import type { SelectFieldProps } from "./props";

import { useDisabled } from "@vef-framework-react/core";

import { Select } from "../../../select";
import { useFieldContext } from "../../contexts";
import { normalizeClearedValue, withFormItem } from "../../helpers";

function SelectComponent<TValue, TOption extends DataOption>({
  disabled,
  onChange,
  ...props
}: SelectFieldProps<TValue, TOption>) {
  const {
    state: {
      value
    },
    handleBlur,
    handleChange
  } = useFieldContext<MaybeNullish<TValue>>();
  const contextDisabled = useDisabled();
  const isDisabled = contextDisabled || disabled;

  return (
    <Select
      {...props}
      disabled={isDisabled}
      value={value as TValue}
      onBlur={handleBlur}
      onChange={(next, option) => {
        handleChange(normalizeClearedValue(next));
        onChange?.(next, option);
      }}
    />
  );
}

export const SelectField
  = withFormItem("SelectField", SelectComponent) as <TValue, TOption extends DataOption>(
    props: FieldComponentProps<SelectFieldProps<TValue, TOption>>
  ) => ReactNode;

export { type SelectFieldProps } from "./props";
