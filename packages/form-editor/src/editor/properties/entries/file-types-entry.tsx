import type { FC } from "react";

import type { EntryComponentProps } from "../../../types";

import { css } from "@emotion/react";
import { globalCssVars, SearchableSelect } from "@vef-framework-react/components";

import { FILE_TYPE_PRESETS, formatFileTypes, parseFileTypes } from "../../../engine/file-types";
import { coerceToString } from "./coerce";
import { EntryField } from "./entry-field";

const selectStyle = { width: "100%" } as const;

const optionCss = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8
});

const formatsCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

const OPTIONS = FILE_TYPE_PRESETS.map(({
  formats,
  label,
  value
}) => {
  return {
    value,
    label,
    formats
  };
});

/**
 * What separates several formats typed or pasted at once.
 */
const SEPARATORS = [",", "，", "、", " "];

/**
 * Property entry for an upload's `accept`: the designer picks kinds of files by
 * name, and types the extension of any format the list does not have. The
 * attribute's own syntax never shows.
 */
export const FileTypesEntry: FC<EntryComponentProps> = ({
  entry,
  field,
  onChange
}) => (
  <EntryField description={entry.description} label={entry.label}>
    <SearchableSelect
      allowClear
      disabled={entry.readOnly}
      mode="tags"
      options={OPTIONS}
      placeholder={entry.placeholder}
      showSearch={{ optionFilterProp: ["label", "formats"] }}
      style={selectStyle}
      tokenSeparators={SEPARATORS}
      value={parseFileTypes(coerceToString(entry.read(field)))}
      optionRender={option => {
        const preset = FILE_TYPE_PRESETS.find(candidate => candidate.value === option.value);

        return preset === undefined
          ? option.label
          : (
              <span css={optionCss}>
                <span>{preset.label}</span>
                <span css={formatsCss}>{preset.formats}</span>
              </span>
            );
      }}
      onChange={(next: string[]) => onChange(formatFileTypes(next))}
    />
  </EntryField>
);
