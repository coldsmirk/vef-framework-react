import type { MaybeNullish } from "@vef-framework-react/shared";

import type { PasswordFieldProps } from "./props";

import { useDisabled } from "@vef-framework-react/core";

import { Input } from "../../../input";
import { useFieldContext } from "../../contexts";
import { normalizeTextFieldValue, withFormItem } from "../../helpers";

function PasswordComponent({
  disabled,
  preserveEmptyString = false,
  ...props
}: PasswordFieldProps) {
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
    <Input.Password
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

export const PasswordField = withFormItem("PasswordField", PasswordComponent);

export { type PasswordFieldProps } from "./props";
