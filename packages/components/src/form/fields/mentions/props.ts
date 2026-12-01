import type { Except } from "@vef-framework-react/shared";

import type { MentionsProps } from "../../../mentions";

export interface MentionsFieldProps extends Except<MentionsProps, "value" | "defaultValue" | "onChange" | "onChangeCapture"> {
  /**
   * Whether to preserve empty string instead of converting to null
   *
   * @default false - Empty strings will be converted to null
   */
  preserveEmptyString?: boolean;
}
