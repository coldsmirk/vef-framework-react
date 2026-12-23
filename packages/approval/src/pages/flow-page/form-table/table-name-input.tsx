import type { CSSProperties } from "react";

import { Input, Text } from "@vef-framework-react/components";

import { FORM_TABLE_NAME_MAX_LENGTH, FORM_TABLE_PREFIX } from "./table-name";

export interface TableNameInputProps {
  value: string;
  /**
   * The name cannot be saved as it stands; the caller says why.
   */
  invalid?: boolean;
  disabled?: boolean;
  style?: CSSProperties;
  onChange: (value: string) => void;
}

/**
 * The storage table name behind its fixed prefix.
 */
export function TableNameInput({
  value,
  invalid,
  disabled,
  style,
  onChange
}: TableNameInputProps) {
  return (
    <Input
      showCount
      aria-label="存储表名"
      disabled={disabled}
      maxLength={FORM_TABLE_NAME_MAX_LENGTH}
      prefix={<Text type="secondary">{FORM_TABLE_PREFIX}</Text>}
      status={invalid ? "error" : undefined}
      style={style}
      value={value}
      onChange={event => onChange(event.target.value)}
    />
  );
}
