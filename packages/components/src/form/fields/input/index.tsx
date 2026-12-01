import type { MaybeNullish } from "@vef-framework-react/shared";

import type { InputFieldProps } from "./props";

import { useDisabled } from "@vef-framework-react/core";

import { Input } from "../../../input";
import { useFieldContext } from "../../contexts";
import { normalizeTextFieldValue, withFormItem } from "../../helpers";

function InputComponent({
  disabled,
  preserveEmptyString = false,
  ...props
}: InputFieldProps) {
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
    <Input
      {...props}
      disabled={isDisabled}
      value={value!}
      onBlur={handleBlur}
      onChange={event => {
        handleChange(normalizeTextFieldValue(event.currentTarget.value, preserveEmptyString));
      }}
    />
  );
}

export const InputField = withFormItem("InputField", InputComponent);

export { type InputFieldProps } from "./props";
