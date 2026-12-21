import type { ReactElement } from "react";

import { Input } from "@vef-framework-react/components";
import { useState } from "react";

export interface KeyInputProps {
  /**
   * The committed key the input shows while it is not being edited.
   */
  value: string;
  placeholder?: string;
  disabled?: boolean;
  /**
   * Receives the raw draft once per commit (blur or Enter); the owner
   * sanitizes and de-duplicates it.
   */
  onCommit: (draft: string) => void;
}

/**
 * A data-binding key input that buffers its draft and commits on blur or
 * Enter. Its owner normalizes the committed value (stripping every non-key
 * character, de-duplicating within the value scope), which is only coherent
 * once per committed value: an input writing on every keystroke would
 * re-render off the already-normalized key, stripping characters and jumping
 * the caret as the user types.
 */
export function KeyInput({
  value,
  placeholder,
  disabled,
  onCommit
}: KeyInputProps): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (): void => {
    if (draft === null) {
      return;
    }

    onCommit(draft);
    setDraft(null);
  };

  return (
    <Input
      disabled={disabled}
      placeholder={placeholder}
      value={draft ?? value}
      onBlur={commit}
      onChange={event => setDraft(event.target.value)}
      onFocus={() => setDraft(value)}
      onPressEnter={commit}
    />
  );
}
