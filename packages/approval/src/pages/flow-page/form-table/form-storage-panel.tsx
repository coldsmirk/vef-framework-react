import type { FlowVersionSummary, FormStorage } from "../../../types";

import {
  Alert,
  Flex,
  Icon,
  OperationButton,
  showSuccessMessage,
  showWarningMessage,
  Stack,
  Text
} from "@vef-framework-react/components";
import { useMutation, useQuery } from "@vef-framework-react/core";
import { DatabaseIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { useFlowApi } from "../../../api";
import { DisableFormTableDialog } from "./disable-dialog";
import { EnableFormTableDialog } from "./enable-dialog";
import { FORM_TABLE_PREFIX } from "./table-name";

export interface FormStoragePanelProps {
  flowId: string;
  /**
   * Permission code gating every change to the tables, the same as
   * publishing's.
   */
  publishPermission: string;
}

/**
 * Whether a flow keeps its form data in storage tables too, and the switch:
 * turning them on builds them from every instance, turning them off drops
 * them, and a rebuild is the way out when either or a publish stopped part
 * way. Renders nothing for a flow without a version or one serving a business
 * kind, whose data the business tables hold.
 */
export function FormStoragePanel({ flowId, publishPermission }: FormStoragePanelProps) {
  const api = useFlowApi();
  const [dialog, setDialog] = useState<"enable" | "disable" | null>(null);
  const { data: versions } = useQuery({
    queryFn: api.findVersions,
    queryKey: [api.findVersions.key, { flowId }]
  });
  // The flow's storage tables ride on its graph; any version's graph carries
  // them, so the newest one — which every flow with a version has — serves.
  const latestVersionId = versions?.[0]?.id;
  const { data: graph } = useQuery({
    queryFn: api.getGraph,
    queryKey: [api.getGraph.key, { flowId, versionId: latestVersionId ?? "" }],
    enabled: latestVersionId !== undefined
  });
  const rebuild = useMutation({
    mutationFn: api.rebuildFormTable,
    meta: { shouldShowSuccessFeedback: false, invalidates: [[api.getGraph.key] as const] }
  });

  if (!graph?.flow) {
    return null;
  }

  const { flow, formStorage } = graph;

  if (!formStorage) {
    return flow.businessKind
      ? null
      : (
          <>
            <Flex align="center" gap="middle" justify="space-between">
              <Text type="secondary">独立存储表未启用。启用后，表单数据另存一份到独立的表，供报表直接查询。</Text>

              <OperationButton
                color="primary"
                icon={<Icon component={DatabaseIcon} />}
                requiredPermissions={publishPermission}
                onClick={() => setDialog("enable")}
              >
                启用
              </OperationButton>
            </Flex>

            {dialog === "enable" && (
              <EnableFormTableDialog
                fields={graph.version?.formFields}
                flowCode={flow.code}
                flowId={flowId}
                onClose={() => setDialog(null)}
              />
            )}
          </>
        );
  }

  const published = versions?.find(version => version.status === "published");

  async function runRebuild(): Promise<void> {
    try {
      const report = await rebuild.mutateAsync({ flowId });
      const message = `存储表已重建，写入 ${report.instanceCount} 条审批单`;

      if (report.failures.length > 0) {
        showWarningMessage(`${message}；${report.failures.length} 个字段有与类型不符的值，已留空`);
      } else {
        showSuccessMessage(message);
      }
    } catch {
      /* surfaced by the http client */
    }
  }

  return (
    <Stack gap={8}>
      <Flex align="center" gap="middle" justify="space-between" wrap="wrap">
        <Flex align="center" gap="small" wrap="wrap">
          <Text type="secondary">独立存储表</Text>
          <Text code>{`${FORM_TABLE_PREFIX}${formStorage.tableName}`}</Text>
          <Text type="secondary">{formStorageState(formStorage, versions ?? [], published)}</Text>
        </Flex>

        <Flex gap="small">
          {published && (
            <OperationButton
              confirmable
              confirmDescription="将按当前发布版本的结构重新建表，并写入所有审批单的数据，期间报表查询会短暂无数据。确定重建？"
              icon={<Icon component={RefreshCwIcon} />}
              requiredPermissions={publishPermission}
              onClick={runRebuild}
            >
              重建
            </OperationButton>
          )}

          <OperationButton
            color="danger"
            icon={<Icon component={Trash2Icon} />}
            requiredPermissions={publishPermission}
            onClick={() => setDialog("disable")}
          >
            停用
          </OperationButton>
        </Flex>
      </Flex>

      {formStorage.isStale && (
        <Alert
          showIcon
          title="存储表的结构已调整，但审批单数据尚未全部写入（上次操作中断）。重建存储表，或再次发布未完成的版本，即可补齐。"
          type="warning"
        />
      )}

      {dialog === "disable" && <DisableFormTableDialog flowId={flowId} tableName={formStorage.tableName} onClose={() => setDialog(null)} />}
    </Stack>
  );
}

/**
 * What the storage tables stand for: the version they mirror, or why they are
 * not built yet.
 */
function formStorageState(
  { versionId }: FormStorage,
  versions: FlowVersionSummary[],
  published: FlowVersionSummary | undefined
): string {
  if (!versionId) {
    return published ? "尚未建出，请重建" : "流程首次发布时建出";
  }

  const mirrored = versions.find(version => version.id === versionId);

  return mirrored ? `按 v${mirrored.version} 的结构建出` : "已建出";
}
