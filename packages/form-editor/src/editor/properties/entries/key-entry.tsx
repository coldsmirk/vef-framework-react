import type { FC } from "react";

import type { EntryComponentProps } from "../../../types";

import { KeyInput } from "../key-input";
import { coerceToString } from "./coerce";
import { EntryField } from "./entry-field";

/**
 * Property-panel renderer for the `key` entry type. The committed value flows
 * through the store's `setBlockKey`, which sanitizes and de-duplicates it
 * within the value scope; {@link KeyInput} keeps that normalization off the
 * typing path.
 */
export const KeyEntry: FC<EntryComponentProps> = ({
  entry,
  field,
  onChange
}) => (
  <EntryField description={entry.description} label={entry.label}>
    <KeyInput
      disabled={entry.readOnly}
      placeholder={entry.placeholder}
      value={coerceToString(entry.read(field))}
      onCommit={onChange}
    />
  </EntryField>
);
