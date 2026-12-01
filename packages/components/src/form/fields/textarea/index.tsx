import type { MaybeNullish } from "@vef-framework-react/shared";

import type { TextAreaFieldProps } from "./props";

import { useDisabled } from "@vef-framework-react/core";

import { Input } from "../../../input";
import { useFieldContext } from "../../contexts";
import { normalizeTextFieldValue, withFormItem } from "../../helpers";

function TextAreaComponent({
  disabled,
  preserveEmptyString = false,
  ...props
}: TextAreaFieldProps) {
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
    <Input.TextArea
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

export const TextAreaField = withFormItem("TextAreaField", TextAreaComponent);

export { type TextAreaFieldProps } from "./props";
