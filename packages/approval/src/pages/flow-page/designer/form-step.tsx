import type { DeviceRegistries, FormSchema } from "@vef-framework-react/form-editor";

import type { StorageMode } from "../../../types";

import { Alert, Flex, globalCssVars, Input, Segmented, Stack, Text } from "@vef-framework-react/components";

import { ApprovalFormEditor } from "../../../components/form-editor";
import { FORM_TABLE_NAME_MAX_LENGTH } from "./types";

const STORAGE_OPTIONS: Array<{ label: string; value: StorageMode }> = [
  { label: "JSON 存储", value: "json" },
  { label: "独立表存储", value: "table" }
];

function isStorageMode(value: unknown): value is StorageMode {
  return value === "json" || value === "table";
}

const STORAGE_HINTS: Record<StorageMode, string> = {
  json: "表单数据以 JSONB 存入实例表，字段可灵活增减，查询能力有限。",
  table: "表单数据投影到该流程的一组独立表（明细表各自成表），各版本共用、随版本调整，适合复杂查询与数据分析。"
};

export interface FormStepProps {
  storageMode: StorageMode;
  /**
   * The name the flow's projection tables derive from under table storage.
   */
  formTableName: string;
  /**
   * The flow's projection tables exist: their name is fixed, and publishing
   * JSON storage drops them.
   */
  hasTables: boolean;
  /**
   * Why the table name cannot be saved, said in the wizard's footer; marks
   * the input.
   */
  tableNameIssue?: string;
  /**
   * Seed for redesigning an existing flow; honored on the editor's first
   * mount only.
   */
  initialSchema?: FormSchema;
  /**
   * The approval-profile registries, owned by the designer so the editor and
   * the save gate share one instance.
   */
  registries: DeviceRegistries;
  onStorageModeChange: (mode: StorageMode) => void;
  onFormTableNameChange: (name: string) => void;
  onSchemaChange: (schema: FormSchema) => void;
}

/**
 * Step 2 — design the form. The rich schema deploys verbatim
 * (`DeployFlowCmd.FormSchema`); the backend derives the flat field list at
 * deploy, and the storage mode decides how that model persists. Table storage
 * keeps one set of tables per flow, named after the storage table name.
 *
 * Every diagnostic — the editor's structural ones and the approval contract's
 * (the bridge projection, a client-side pre-check of the server parser) —
 * lives in the editor's own status bar, where each one jumps to its field, so
 * the canvas keeps its full height; the wizard's footer only says why the step
 * cannot advance. `ApprovalFormEditor` reports both kinds, and offers the
 * applicant attributes and the host's form globals as system variables.
 */
export function FormStep({
  storageMode,
  formTableName,
  hasTables,
  tableNameIssue,
  initialSchema,
  registries,
  onStorageModeChange,
  onFormTableNameChange,
  onSchemaChange
}: FormStepProps) {
  return (
    <Stack gap={8} style={{ height: "100%", minHeight: 0 }}>
      <Flex align="center" gap="middle" wrap="wrap">
        <Text type="secondary">存储模式</Text>

        <Segmented
          options={STORAGE_OPTIONS}
          value={storageMode}
          onChange={next => {
            if (isStorageMode(next)) {
              onStorageModeChange(next);
            }
          }}
        />

        {storageMode === "table" && (
          <Flex align="center" gap="small">
            <Text type="secondary">存储表名</Text>

            <Input
              aria-label="存储表名"
              disabled={hasTables}
              maxLength={FORM_TABLE_NAME_MAX_LENGTH}
              prefix={<Text type="secondary">apv_form_</Text>}
              status={tableNameIssue ? "error" : undefined}
              style={{ width: 300 }}
              title={hasTables ? "存储表已建出，表名不可修改" : undefined}
              value={formTableName}
              onChange={event => onFormTableNameChange(event.target.value)}
            />
          </Flex>
        )}

        <Text style={{ fontSize: globalCssVars.fontSizeSm }} type="secondary">
          {STORAGE_HINTS[storageMode]}
        </Text>
      </Flex>

      {storageMode === "json" && hasTables && (
        <Alert
          showIcon
          title="该流程已有独立存储表：以 JSON 存储发布后，这些表会被删除，实例数据仍保留在实例表中。"
          type="warning"
        />
      )}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          border: `1px solid ${globalCssVars.colorBorderSecondary}`,
          borderRadius: 8,
          overflow: "hidden"
        }}
      >
        <ApprovalFormEditor
          initialSchema={initialSchema}
          registries={registries}
          onSchemaChange={onSchemaChange}
        />
      </div>
    </Stack>
  );
}
