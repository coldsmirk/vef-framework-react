import type { FieldPermission, FormFieldDefinition } from "../../types";

import { css } from "@emotion/react";
import { globalCssVars, Radio, Tooltip } from "@vef-framework-react/components";
import { TriangleAlertIcon } from "lucide-react";

import { useEditorPlugins } from "../../plugins";

const tableStyle = css({
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 13,

  "th, td": {
    padding: "8px 6px",
    textAlign: "center",
    borderBottom: `1px solid ${globalCssVars.colorBorderSecondary}`
  },

  th: {
    fontWeight: 600,
    color: globalCssVars.colorTextSecondary,
    fontSize: 12,
    background: globalCssVars.colorFillQuaternary
  },

  "td:first-of-type": {
    textAlign: "left",
    fontWeight: 500
  }
});

const emptyStyle = css({
  fontSize: 13,
  color: globalCssVars.colorTextQuaternary,
  padding: "8px 0"
});

const deviceNoteStyle = css({
  marginInlineStart: 6,
  fontSize: 12,
  fontWeight: 400,
  color: globalCssVars.colorTextTertiary
});

const DEVICE_NOTES = {
  pc: "仅 PC 端",
  mobile: "仅移动端"
} as const;

const permissionCellStyle = css({
  position: "relative",
  display: "inline-flex",
  alignItems: "center"
});

// The radio's own trailing margin and the warning beside it stay out of the
// flow, so a warned radio keeps in line with its column.
const RADIO_STYLE = { marginInlineEnd: 0 } as const;

const warningIconStyle = css({
  position: "absolute",
  insetInlineStart: "100%",
  marginInlineStart: 4,
  display: "inline-flex",
  color: globalCssVars.colorWarningText,
  cursor: "help"
});

/**
 * Deadlock hint: a linkage-hideable field set to `required` can be hidden when
 * the form is submitted, and the backend's linkage-blind required check would
 * then refuse it forever. Non-blocking (the combination is legitimate when the
 * person can edit the controlling field), so it stays a per-row tooltip and
 * never enters validateFlowDefinition's publish gate.
 */
function fieldWarning(field: FormFieldDefinition, permission: string): string | undefined {
  return permission === "required" && field.hasConditionalVisibility === true
    ? `字段「${field.label}」存在联动隐藏规则，设为必填后若在提交时被隐藏将无法提交`
    : undefined;
}

interface PermissionOption<T extends string> {
  label: string;
  value: T;
}

/**
 * The permissions of a node whose people can fill the form in.
 */
export const FORM_FIELD_PERMISSIONS: ReadonlyArray<PermissionOption<FieldPermission>> = [
  { label: "可见", value: "visible" },
  { label: "可编辑", value: "editable" },
  { label: "隐藏", value: "hidden" },
  { label: "必填", value: "required" }
];

interface FieldPermissionTableProps<T extends string = string> {
  permissions: ReadonlyArray<PermissionOption<T>>;
  /**
   * What a field the node leaves out may be done with, mirroring the backend's
   * `approval.DefaultFieldPermission` / `DefaultStartFieldPermission`.
   */
  defaultPermission: T;
  value: Record<string, T>;
  onChange: (value: Record<string, T>) => void;
  /**
   * What the designer should know about a field under a permission, shown as a
   * warning beside the chosen one.
   */
  getWarning?: (field: FormFieldDefinition, permission: T) => string | undefined;
  disabled?: boolean;
}

export function FieldPermissionTable<T extends string>({
  permissions,
  defaultPermission,
  value,
  onChange,
  getWarning,
  disabled
}: FieldPermissionTableProps<T>) {
  const plugins = useEditorPlugins();
  const { formFields } = plugins;

  if (!formFields || formFields.length === 0) {
    return <div css={emptyStyle}>请先配置表单字段</div>;
  }

  const handleChange = (fieldKey: string, permission: T) => {
    onChange({ ...value, [fieldKey]: permission });
  };

  return (
    <table css={tableStyle}>
      <thead>
        <tr>
          <th style={{ textAlign: "left" }}>字段</th>
          {permissions.map(p => <th key={p.value}>{p.label}</th>)}
        </tr>
      </thead>

      <tbody>
        {formFields.map(field => (
          <tr key={field.key}>
            <td>
              {field.label}
              {field.device && <span css={deviceNoteStyle}>{DEVICE_NOTES[field.device]}</span>}
            </td>

            {permissions.map(permission => {
              const isChecked = (value[field.key] ?? defaultPermission) === permission.value;
              const warning = isChecked ? fieldWarning(field, permission.value) ?? getWarning?.(field, permission.value) : undefined;

              return (
                <td key={permission.value}>
                  <span css={permissionCellStyle}>
                    <Radio
                      aria-label={`${field.label}：${permission.label}`}
                      checked={isChecked}
                      disabled={disabled}
                      style={RADIO_STYLE}
                      onChange={() => handleChange(field.key, permission.value)}
                    />

                    {warning !== undefined && (
                      <Tooltip title={warning}>
                        <span aria-label={warning} css={warningIconStyle} role="img">
                          <TriangleAlertIcon size={14} />
                        </span>
                      </Tooltip>
                    )}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
