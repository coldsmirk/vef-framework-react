import type { MaybeNullish } from "@vef-framework-react/shared";

import type { IconPickerFieldProps } from "./props";

import { useDisabled } from "@vef-framework-react/core";

import { IconPicker } from "../../../icon-picker";
import { useFieldContext } from "../../contexts";
import { normalizeClearedValue, withFormItem } from "../../helpers";

function IconPickerComponent({
  disabled,
  ...props
}: IconPickerFieldProps) {
  const {
    state: {
      value
    },
    handleBlur,
    handleChange
  } = useFieldContext<MaybeNullish<string>>();
  const contextDisabled = useDisabled();
  const isDisabled = contextDisabled || disabled;

  return (
    <IconPicker
      {...props}
      disabled={isDisabled}
      value={value}
      onBlur={handleBlur}
      onChange={next => handleChange(normalizeClearedValue(next))}
    />
  );
}

export const IconPickerField = withFormItem("IconPickerField", IconPickerComponent);

export { type IconPickerFieldProps } from "./props";
