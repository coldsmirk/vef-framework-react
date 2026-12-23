import type { FormFieldDefinition } from "@vef-framework-react/approval-flow-editor";

import { Alert, Button, Flex, Labeled, showSuccessMessage, Spin, Stack, Text } from "@vef-framework-react/components";
import { useMutation, useQuery, useQueryClient } from "@vef-framework-react/core";
import { useState } from "react";

import { useFlowApi } from "../../../api";
import { CappedModal } from "../../../components/capped-modal";
import { ConversionFailureList, fieldLabels } from "./conversion-failures";
import { FORM_TABLE_NAME_HINT, formTableNameIssue, suggestFormTableName } from "./table-name";
import { TableNameInput } from "./table-name-input";

export interface EnableFormTableDialogProps {
  flowId: string;
  /**
   * The flow's code, from which the table name is proposed.
   */
  flowCode: string;
  /**
   * The flow's fields, naming the values that do not fit.
   */
  fields?: FormFieldDefinition[] | null;
  onClose: () => void;
}

/**
 * Turns storage tables on for a running flow. Opening it dry-runs the build,
 * so the user knows how many instances it writes and which values stay empty
 * before confirming.
 */
export function EnableFormTableDialog({
  flowId,
  flowCode,
  fields,
  onClose
}: EnableFormTableDialogProps) {
  const api = useFlowApi();
  const client = useQueryClient();
  const [name, setName] = useState(() => suggestFormTableName(flowCode));
  const issue = formTableNameIssue(name.trim());

  // Never served from cache: the instances may have changed since.
  const preview = useQuery({
    queryFn: api.previewFormTable,
    queryKey: [api.previewFormTable.key, { flowId }],
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    meta: { shouldShowErrorFeedback: false }
  });
  // A build that fails part way leaves the tables on, so the panel reloads
  // whichever way this ends.
  const enable = useMutation({
    mutationFn: api.enableFormTable,
    meta: { shouldShowSuccessFeedback: false },
    onSettled: () => client.invalidateQueries({ queryKey: [api.getGraph.key] })
  });

  async function confirm(): Promise<void> {
    try {
      const report = await enable.mutateAsync({ flowId, tableName: name.trim() });

      showSuccessMessage(report.instanceCount > 0 ? `独立存储表已启用，写入 ${report.instanceCount} 条审批单` : "独立存储表已启用");
      onClose();
    } catch {
      /* surfaced by the http client */
    }
  }

  return (
    <CappedModal
      open
      closable={!enable.isPending}
      keyboard={!enable.isPending}
      mask={{ closable: !enable.isPending }}
      title="启用独立存储表"
      width={640}
      footer={(
        <>
          <Button disabled={enable.isPending} onClick={onClose}>取消</Button>
          <Button disabled={issue !== undefined || !preview.data} loading={enable.isPending} type="primary" onClick={() => void confirm()}>启用</Button>
        </>
      )}
      onCancel={onClose}
    >
      <Stack gap={16}>
        <Text type="secondary">表单数据仍保存在审批单中，另外写入独立的表（明细表各自成表），供报表直接查询。启用不产生新版本，之后发布新版本时，存储表随表单调整。</Text>

        <Labeled required hint={issue ? <Text type="danger">{issue}</Text> : FORM_TABLE_NAME_HINT} label="存储表名">
          <TableNameInput disabled={enable.isPending} invalid={issue !== undefined} value={name} onChange={setName} />
        </Labeled>

        {preview.isFetching && (
          <Flex align="center" gap="small">
            <Spin size="small" />
            <Text type="secondary">正在检查已有的审批单</Text>
          </Flex>
        )}

        {preview.error && !preview.isFetching && (
          <Alert
            showIcon
            action={<Button size="small" onClick={() => void preview.refetch()}>重试</Button>}
            title={preview.error.message}
            type="error"
          />
        )}

        {preview.data && !preview.isFetching && (
          <Alert
            showIcon
            type="info"
            title={preview.data.instanceCount > 0
              ? `启用时会把已有的 ${preview.data.instanceCount} 条审批单写入存储表。`
              : "目前没有需要写入的审批单，之后发起的审批会写入存储表。"}
          />
        )}

        {preview.data && !preview.isFetching && preview.data.failures.length > 0 && (
          <Alert
            showIcon
            description={<ConversionFailureList failures={preview.data.failures} labels={fieldLabels(fields)} />}
            title="以下数据与字段当前的类型不符，在存储表中会留空；审批单中的原值不变"
            type="warning"
          />
        )}
      </Stack>
    </CappedModal>
  );
}
