import type { MaybeNullish } from "@vef-framework-react/shared";

import type { AutoCompleteFieldProps } from "./props";

import { useDisabled } from "@vef-framework-react/core";

import { styles } from "../../../_base";
import { AutoComplete } from "../../../auto-complete";
import { useFieldContext } from "../../contexts";
import { normalizeTextFieldValue, withFormItem } from "../../helpers";

function AutoCompleteComponent({
  disabled,
  preserveEmptyString = false,
  ...props
}: AutoCompleteFieldProps) {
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
    <AutoComplete
      {...props}
      css={styles.fullWidth}
      disabled={isDisabled}
      value={value ?? undefined}
      onBlur={handleBlur}
      onChange={input => {
        handleChange(normalizeTextFieldValue(input, preserveEmptyString));
      }}
    />
  );
}

export const AutoCompleteField = withFormItem("AutoCompleteField", AutoCompleteComponent);

export { type AutoCompleteFieldProps } from "./props";
