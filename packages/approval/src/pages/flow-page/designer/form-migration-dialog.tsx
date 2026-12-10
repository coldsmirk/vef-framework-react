import type { FormFieldDefinition } from "@vef-framework-react/approval-flow-editor";
import type { TableColumn } from "@vef-framework-react/components";
import type { FormSchema } from "@vef-framework-react/form-editor";

import type { FieldMigration, FormMigrationChange, FormMigrationPreview } from "../../../types";
import type { ConversionPreset, MigrationRow } from "./form-migration";

import { Alert, Button, Checkbox, Flex, Input, Select, Stack, Table, Tag, Text } from "@vef-framework-react/components";
import { useMutation } from "@vef-framework-react/core";
import { useState } from "react";

import { useFlowApi } from "../../../api";
import { CappedModal } from "../../../components/capped-modal";
import {
  describeShape,
  emptyRow,
  missingConversions,
  PRESET_LABELS,
  presetsFor,
  renameCandidates,
  toFieldMigrations
} from "./form-migration";

const CHANGE_TAGS: Record<FormMigrationChange["change"], { color: string; label: string }> = {
  added: { color: "green", label: "新增" },
  removed: { color: "red", label: "删除" },
  renamed: { color: "blue", label: "改名" },
  retyped: { color: "orange", label: "类型变化" }
};

export interface FormMigrationDialogProps {
  flowId: string;
  /**
   * The flow's storage table name, for the summary.
   */
  tableName: string;
  /**
   * The design being saved.
   */
  formSchema: FormSchema | null;
  baseFields?: FormFieldDefinition[] | null;
  draftFields?: FormFieldDefinition[];
  /**
   * The rows to start from — the suggested renames — and the preview of the
   * design under them.
   */
  initialRows: MigrationRow[];
  initialPreview: FormMigrationPreview;
  onConfirm: (rules: FieldMigration[]) => void;
  onCancel: () => void;
}

/**
 * Asks how existing data moves into a table-storage design before it is
 * saved: which removed field an added one continues (a rename), how a column
 * whose type changed converts, and what a failed conversion writes. A dry run
 * converts every existing instance without writing; confirming needs a
 * current dry run, a conversion for every incompatible change and, where some
 * values fail, the user's word on what they become.
 */
export function FormMigrationDialog({
  flowId,
  tableName,
  formSchema,
  baseFields,
  draftFields,
  initialRows,
  initialPreview,
  onConfirm,
  onCancel
}: FormMigrationDialogProps) {
  const api = useFlowApi();
  const [rows, setRows] = useState(initialRows);
  const [preview, setPreview] = useState(initialPreview);
  // The shown preview reflects the rows; any edit makes it stale.
  const [stale, setStale] = useState(false);
  const [failuresConfirmed, setFailuresConfirmed] = useState(false);
  const dryRun = useMutation({ mutationFn: api.previewFormMigration, meta: { shouldShowErrorFeedback: false } });

  const rules = toFieldMigrations(rows, preview.changes);
  const missing = missingConversions(rows, preview.changes);

  async function runDryRun(): Promise<void> {
    try {
      const next = await dryRun.mutateAsync({
        flowId,
        formSchema: formSchema ?? undefined,
        formMigration: { fields: rules }
      });

      setPreview(next);
      setStale(false);
      setFailuresConfirmed(false);
    } catch {
      /* shown inline */
    }
  }

  function updateRow(key: string, patch: Partial<MigrationRow>): void {
    setRows(prev => {
      const existing = prev.find(row => row.key === key);

      return existing
        ? prev.map(row => row.key === key ? { ...row, ...patch } : row)
        : [...prev, { ...emptyRow(key), ...patch }];
    });
    setStale(true);
  }

  // The draft's labels win over the published version's.
  const labels = new Map<string, string>();
  const allFields = [...baseFields ?? [], ...draftFields ?? []];

  for (const field of allFields) {
    labels.set(field.key, field.label);

    const fieldColumns = field.columns ?? [];

    for (const column of fieldColumns) {
      labels.set(`${field.key}.${column.key}`, `${field.label} / ${column.label}`);
    }
  }

  const columns: Array<TableColumn<FormMigrationChange>> = [
    {
      title: "字段",
      dataIndex: "key",
      width: 200,
      render: (key: string) => (
        <Stack gap={0}>
          <Text>{labels.get(key) ?? key}</Text>
          <Text type="secondary">{key}</Text>
        </Stack>
      )
    },
    {
      title: "变化",
      dataIndex: "change",
      width: 150,
      render: (_value, change) => (
        <Flex gap="small" wrap="wrap">
          <Tag color={CHANGE_TAGS[change.change].color}>{CHANGE_TAGS[change.change].label}</Tag>
          {change.from && <Text type="secondary">{`取自 ${change.from}`}</Text>}
        </Flex>
      )
    },
    {
      title: "列类型",
      dataIndex: "after",
      width: 170,
      render: (_value, change) => change.change === "removed"
        ? "-"
        : change.before ? `${describeShape(change.before)} → ${describeShape(change.after)}` : describeShape(change.after)
    },
    {
      title: "迁移方式",
      dataIndex: "isRuleRequired",
      render: (_value, change) => (
        <ConversionCell
          baseFields={baseFields}
          change={change}
          changes={preview.changes}
          draftFields={draftFields}
          row={rows.find(row => row.key === change.key)}
          onChange={patch => updateRow(change.key, patch)}
        />
      )
    }
  ];

  const { failures } = preview;
  const canConfirm = !stale && !dryRun.isPending && missing.length === 0 && (failures.length === 0 || failuresConfirmed);

  return (
    <CappedModal
      open
      title="迁移已有数据"
      width={1080}
      footer={(
        <Flex align="center" gap="small" justify="flex-end">
          {missing.length > 0 && <Text type="danger">{`还有 ${missing.length} 个字段需要选择转换方式`}</Text>}
          {missing.length === 0 && stale && <Text type="warning">规则已修改，请先试运行</Text>}
          <Button onClick={onCancel}>取消</Button>
          <Button loading={dryRun.isPending} onClick={() => void runDryRun()}>试运行</Button>
          <Button disabled={!canConfirm} type="primary" onClick={() => onConfirm(rules)}>确认并保存</Button>
        </Flex>
      )}
      onCancel={onCancel}
    >
      <Stack gap={12}>
        <Alert
          showIcon
          title={`发布后，存储表 apv_form_${tableName} 将按以下变化调整，现有 ${preview.instanceCount} 条审批单的数据会按迁移方式重新写入；审批单本身的数据不会改变。`}
          type="info"
        />

        {dryRun.error && <Alert showIcon title={dryRun.error.message} type="error" />}

        <Table<FormMigrationChange>
          columns={columns}
          dataSource={preview.changes}
          pagination={false}
          rowKey="key"
          size="small"
        />

        {!stale && failures.length > 0 && (
          <Alert
            showIcon
            title="以下数据无法转换，将写入“失败时的值”（未填写则为空）"
            type="warning"
            description={(
              <Stack gap={4}>
                {failures.map(failure => (
                  <Text key={failure.key}>
                    {`${labels.get(failure.key) ?? failure.key}：${failure.count} 条，例如 `}
                    {(failure.samples ?? []).slice(0, 3).map(sample => `${sample.instanceNo}（${JSON.stringify(sample.value)}）`).join("、")}
                  </Text>
                ))}

                <Checkbox checked={failuresConfirmed} onChange={event => setFailuresConfirmed(event.target.checked)}>
                  已确认无法转换的数据按“失败时的值”写入
                </Checkbox>
              </Stack>
            )}
          />
        )}
      </Stack>
    </CappedModal>
  );
}

interface ConversionCellProps {
  change: FormMigrationChange;
  changes: FormMigrationChange[];
  row?: MigrationRow;
  baseFields?: FormFieldDefinition[] | null;
  draftFields?: FormFieldDefinition[];
  onChange: (patch: Partial<MigrationRow>) => void;
}

/**
 * The migration controls of one change: the source a new field continues,
 * and the conversion of a column whose type moved.
 */
function ConversionCell({
  change,
  changes,
  row,
  baseFields,
  draftFields,
  onChange
}: ConversionCellProps) {
  if (change.change === "removed") {
    return <Text type="secondary">该列的数据不再投影（审批单数据保留）</Text>;
  }

  const candidates = renameCandidates(change.key, changes, baseFields, draftFields);
  // A cleared source stays cleared until the next dry run reports it.
  const { from } = row ?? change;
  const sources = from !== undefined && !candidates.includes(from) ? [from, ...candidates] : candidates;
  // Every kept or added scalar reports its target shape; a detail table none.
  const isTable = change.after === undefined;
  const convertible = !isTable && (change.change !== "added" || from !== undefined);
  const preset = row?.preset ?? "none";
  const presets: ConversionPreset[] = change.isRuleRequired ? presetsFor(change.after) : ["none", ...presetsFor(change.after)];

  return (
    <Stack gap={6}>
      {sources.length > 0 && (
        <Select
          allowClear
          aria-label="取值自"
          placeholder="新字段，不取旧数据"
          size="small"
          style={{ width: 240 }}
          value={from}
          options={sources.map(source => {
            return { label: `取自原字段 ${source}`, value: source };
          })}
          onChange={(value: string | undefined) => onChange({ from: value ?? undefined })}
        />
      )}

      {convertible && (
        <Flex gap="small" wrap="wrap">
          <Select
            aria-label="转换方式"
            placeholder="选择转换方式"
            size="small"
            status={change.isRuleRequired && preset === "none" ? "error" : undefined}
            style={{ width: 150 }}
            value={preset === "none" && change.isRuleRequired ? undefined : preset}
            options={presets.map(item => {
              return { label: PRESET_LABELS[item], value: item };
            })}
            onChange={(value: ConversionPreset) => onChange({ preset: value })}
          />

          {preset === "text_to_date" && (
            <Input
              aria-label="日期格式"
              placeholder="YYYY-MM-DD"
              size="small"
              style={{ width: 160 }}
              value={row?.dateFormat}
              onChange={event => onChange({ dateFormat: event.target.value })}
            />
          )}

          {preset === "custom" && (
            <Input
              aria-label="表达式"
              placeholder="例如 value == nil ? nil : string(value)"
              size="small"
              style={{ width: 320 }}
              value={row?.expression}
              onChange={event => onChange({ expression: event.target.value })}
            />
          )}

          {preset !== "none" && preset !== "clear" && (
            <Input
              aria-label="失败时的值"
              placeholder="失败时的值（空为 NULL）"
              size="small"
              style={{ width: 180 }}
              value={row?.defaultText}
              onChange={event => onChange({ defaultText: event.target.value })}
            />
          )}
        </Flex>
      )}

      {convertible && preset === "value_map" && (
        <Input.TextArea
          aria-label="值映射"
          autoSize={{ minRows: 2, maxRows: 6 }}
          placeholder={"每行一对：旧值=新值\n例如 A=approved"}
          style={{ maxWidth: 480 }}
          value={row?.valueMapText}
          onChange={event => onChange({ valueMapText: event.target.value })}
        />
      )}
    </Stack>
  );
}
