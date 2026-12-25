import type { FC } from "react";

import type { FieldPermission, FormFieldDefinition, StartNodeData } from "../../types";

import { useEditorPlugins } from "../../plugins";
import { useEditorStore } from "../../store";
import { BasicNodeConfig } from "./basic-node-config";
import { FieldPermissionTable, FORM_FIELD_PERMISSIONS } from "./field-permission-table";
import { ConfigSection } from "./shared";

/**
 * A field the applicant may not write takes no linkage assignment either, so
 * what the form would have filled in for them is not submitted.
 */
function assignmentWarning(field: FormFieldDefinition, permission: FieldPermission): string | undefined {
  const isWritable = permission === "editable" || permission === "required";

  return field.isLinkageAssigned === true && !isWritable
    ? `字段「${field.label}」由联动自动赋值，设为可见或隐藏后不再赋值，提交时没有值。只是不想让发起人修改的话，请保持可编辑，并在表单设计器中将该字段设为默认禁用`
    : undefined;
}

/**
 * Config for the start node: the basic info, and what the applicant may do with
 * each form field. A business flow submits through its business page, so it has
 * no permissions here.
 */
export const StartNodeConfig: FC<{ nodeId: string }> = ({ nodeId }) => {
  const fieldPermissions = useEditorStore(s => (s.nodes.find(n => n.id === nodeId)?.data as StartNodeData | undefined)?.fieldPermissions);
  const readonly = useEditorStore(s => s.readonly);
  const updateNodeData = useEditorStore(s => s.updateNodeData);
  const { businessKind } = useEditorPlugins();

  return (
    <>
      <BasicNodeConfig nodeId={nodeId} />

      {!businessKind && (
        <ConfigSection title="表单权限">
          <FieldPermissionTable
            defaultPermission="editable"
            disabled={readonly}
            getWarning={assignmentWarning}
            permissions={FORM_FIELD_PERMISSIONS}
            value={fieldPermissions ?? {}}
            onChange={next => updateNodeData(nodeId, { fieldPermissions: next })}
          />
        </ConfigSection>
      )}
    </>
  );
};
