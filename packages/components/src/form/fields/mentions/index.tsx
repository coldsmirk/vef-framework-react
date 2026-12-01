import type { MaybeNullish } from "@vef-framework-react/shared";

import type { MentionsFieldProps } from "./props";

import { useDisabled } from "@vef-framework-react/core";

import { styles } from "../../../_base";
import { Mentions } from "../../../mentions";
import { useFieldContext } from "../../contexts";
import { normalizeTextFieldValue, withFormItem } from "../../helpers";

function MentionsComponent({
  disabled,
  preserveEmptyString = false,
  ...props
}: MentionsFieldProps) {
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
    <Mentions
      {...props}
      css={styles.fullWidth}
      disabled={isDisabled}
      value={value ?? ""}
      onBlur={handleBlur}
      onChange={input => {
        handleChange(normalizeTextFieldValue(input, preserveEmptyString));
      }}
    />
  );
}

export const MentionsField = withFormItem("MentionsField", MentionsComponent);

export { type MentionsFieldProps } from "./props";
