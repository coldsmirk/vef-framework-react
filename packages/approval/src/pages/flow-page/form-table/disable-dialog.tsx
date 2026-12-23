import { Alert, Button, Input, Labeled, showSuccessMessage, Stack } from "@vef-framework-react/components";
import { useMutation, useQueryClient } from "@vef-framework-react/core";
import { useState } from "react";

import { useFlowApi } from "../../../api";
import { CappedModal } from "../../../components/capped-modal";
import { FORM_TABLE_PREFIX } from "./table-name";

export interface DisableFormTableDialogProps {
  flowId: string;
  tableName: string;
  onClose: () => void;
}

/**
 * Turns a flow's storage tables off, which drops them: reports reading them
 * break, so the user types the table's name to confirm.
 */
export function DisableFormTableDialog({
  flowId,
  tableName,
  onClose
}: DisableFormTableDialogProps) {
  const api = useFlowApi();
  const client = useQueryClient();
  const [typed, setTyped] = useState("");
  const physicalName = `${FORM_TABLE_PREFIX}${tableName}`;
  const disable = useMutation({
    mutationFn: api.disableFormTable,
    meta: { shouldShowSuccessFeedback: false },
    onSettled: () => client.invalidateQueries({ queryKey: [api.getGraph.key] })
  });

  async function confirm(): Promise<void> {
    try {
      await disable.mutateAsync({ flowId });
      showSuccessMessage("独立存储表已停用");
      onClose();
    } catch {
      /* surfaced by the http client */
    }
  }

  return (
    <CappedModal
      open
      closable={!disable.isPending}
      keyboard={!disable.isPending}
      mask={{ closable: !disable.isPending }}
      title="停用独立存储表"
      footer={(
        <>
          <Button disabled={disable.isPending} onClick={onClose}>取消</Button>
          <Button danger disabled={typed.trim() !== physicalName} loading={disable.isPending} type="primary" onClick={() => void confirm()}>停用并删除</Button>
        </>
      )}
      onCancel={onClose}
    >
      <Stack gap={16}>
        <Alert
          showIcon
          title={`${physicalName} 及其明细表会被删除，直接查询这些表的报表将无法使用。审批单的数据不受影响，之后可以重新启用。`}
          type="warning"
        />

        <Labeled label={`输入 ${physicalName} 以确认`}>
          <Input
            aria-label="确认存储表名"
            disabled={disable.isPending}
            placeholder={physicalName}
            value={typed}
            onChange={event => setTyped(event.target.value)}
          />
        </Labeled>
      </Stack>
    </CappedModal>
  );
}
