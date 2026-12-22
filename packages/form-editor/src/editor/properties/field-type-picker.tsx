import type { ReactElement } from "react";

import type { FieldDefinition, FormField } from "../../types";

import { css } from "@emotion/react";
import { globalCssVars, Select } from "@vef-framework-react/components";
import { useId } from "react";

import { collectConversionTargets } from "../../engine/schema/convert-field";
import { EditorIcon } from "../../icons";
import { useDeviceRegistries } from "../../store/engine-provider";
import { useFormEditorStore, useFormEditorStoreApi } from "../../store/form-store";
import { FIELD_GROUP_LABELS, groupDefinitions } from "../palette/field-groups";
import { convertFieldWithConfirm } from "./convert-field-confirm";

/**
 * The popup's width, set apart from the picker's: the header leaves the picker
 * little room, and a list as narrow would cut the control names.
 */
const POPUP_WIDTH = 220;

const nameCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

const pickerCss = css({
  alignSelf: "flex-start",
  minWidth: 120
});

const optionCss = css({
  display: "flex",
  alignItems: "center",
  gap: 8,

  "& svg": {
    width: 14,
    height: 14,
    color: globalCssVars.colorTextSecondary
  }
});

export interface FieldTypePickerProps {
  field: FormField;
  definition: FieldDefinition;
}

/**
 * The control a field uses, and — for an input with others to switch to — the
 * way to change it. The value stays the field's own until a switch commits, so
 * a declined confirmation leaves nothing to put back.
 */
export function FieldTypePicker({ definition, field }: FieldTypePickerProps): ReactElement {
  const schema = useFormEditorStore(state => state.schema);
  const device = useFormEditorStore(state => state.device);
  const storeApi = useFormEditorStoreApi();
  const registries = useDeviceRegistries();
  // Its own id: the one antd falls back to under test is shared by every
  // component, and a dialog would then read this picker as its title.
  const id = useId();
  // Not memoized: the registries keep their identity when a control is
  // registered or removed, so a memo keyed on them would go stale.
  const targets = collectConversionTargets({
    schema,
    device,
    fieldId: field.id,
    registries
  });

  if (targets.length < 2) {
    return <span css={nameCss}>{definition.config.name}</span>;
  }

  return (
    <Select
      aria-label="控件类型"
      css={pickerCss}
      id={id}
      popupMatchSelectWidth={POPUP_WIDTH}
      showSearch={{ optionFilterProp: ["label"] }}
      size="small"
      value={field.type}
      optionRender={option => {
        const target = targets.find(candidate => candidate.config.type === option.value);

        return (
          <span css={optionCss}>
            <EditorIcon name={target?.config.icon ?? "square"} />
            {option.label}
          </span>
        );
      }}
      options={groupDefinitions(targets).map(([group, definitions]) => {
        return {
          label: FIELD_GROUP_LABELS[group],
          title: FIELD_GROUP_LABELS[group],
          options: definitions.map(({ config }) => {
            return { value: config.type as string, label: config.name };
          })
        };
      })}
      onChange={type => convertFieldWithConfirm(storeApi, registries, field.id, type)}
    />
  );
}
