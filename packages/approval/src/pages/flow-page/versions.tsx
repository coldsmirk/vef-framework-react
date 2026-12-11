import type { TableColumn } from "@vef-framework-react/components";

import type { Flow, FlowVersionSummary } from "../../types";

import {
  Alert,
  Drawer,
  Flex,
  OperationButton,
  showSuccessMessage,
  showWarningMessage,
  Stack,
  Table,
  Text
} from "@vef-framework-react/components";
import { useMutation, useQuery } from "@vef-framework-react/core";

import { useFlowApi } from "../../api";
import { formatTimestamp, VersionStatusTag } from "../../components";

export interface FlowVersionsDrawerProps {
  flow: Flow | null;
  open: boolean;
  /**
   * Permission code gating the publish action.
   */
  publishPermission: string;
  onClose: () => void;
}

/**
 * The version history of one flow: every deploy in descending order, with
 * publish for drafts. Publishing archives the previously published version;
 * running instances keep the version they started on.
 */
export function FlowVersionsDrawer({
  flow,
  open,
  publishPermission,
  onClose
}: FlowVersionsDrawerProps) {
  const api = useFlowApi();

  const {
    data: versions,
    isLoading,
    refetch
  } = useQuery({
    queryFn: api.findVersions,
    queryKey: [api.findVersions.key, { flowId: flow?.id ?? "" }],
    enabled: open && flow !== null
  });

  // Publishing also refreshes the flow list behind the drawer (its
  // current-version column) and the storage tables it may have moved.
  const publishVersion = useMutation({
    mutationFn: api.publishVersion,
    meta: { shouldShowSuccessFeedback: false, invalidates: [[api.findFlows.key] as const, [api.getGraph.key] as const] }
  });

  const columns: Array<TableColumn<FlowVersionSummary>> = [
    {
      title: "版本",
      dataIndex: "version",
      width: 90,
      render: (value: number) => <Text strong>{`v${value}`}</Text>
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 100,
      render: (value: FlowVersionSummary["status"]) => <VersionStatusTag status={value} />
    },
    {
      title: "说明",
      dataIndex: "description",
      ellipsis: true,
      render: (value: string | null | undefined) => value ?? "-"
    },
    {
      title: "存储模式",
      dataIndex: "storageMode",
      width: 110,
      render: (value: FlowVersionSummary["storageMode"]) => value === "table" ? "独立表" : "JSON"
    },
    {
      title: "部署时间",
      dataIndex: "createdAt",
      width: 160,
      render: (value: string | undefined) => formatTimestamp(value)
    },
    {
      title: "发布时间",
      dataIndex: "publishedAt",
      width: 160,
      render: (value: string | null | undefined) => formatTimestamp(value)
    },
    {
      title: "操作",
      dataIndex: "id",
      width: 100,
      render: (_value, row) => row.status === "draft"
        ? (
            <OperationButton
              confirmable
              color="primary"
              confirmDescription="发布后新发起的审批将立即使用该版本，确定发布？"
              requiredPermissions={publishPermission}
              onClick={async () => {
                try {
                  await publishVersion.mutateAsync({ versionId: row.id });
                  showSuccessMessage("版本已发布");
                  await refetch();
                } catch {
                  /* surfaced by the http client */
                }
              }}
            >
              发布
            </OperationButton>
          )
        : null
    }
  ];

  return (
    <Drawer
      open={open}
      size={720}
      title={flow ? `版本历史 · ${flow.name}` : "版本历史"}
      onClose={onClose}
    >
      <Stack gap={12}>
        {open && flow && <FormStoragePanel flowId={flow.id} publishPermission={publishPermission} />}

        <Table<FlowVersionSummary>
          columns={columns}
          dataSource={versions ?? []}
          loading={isLoading}
          pagination={false}
          rowKey="id"
          size="small"
        />
      </Stack>
    </Drawer>
  );
}

export interface FormStoragePanelProps {
  flowId: string;
  /**
   * Permission code gating the rebuild, the same as publishing's.
   */
  publishPermission: string;
}

/**
 * A flow's storage tables: their name, the version whose structure they
 * mirror, and a rebuild from every instance — the way out when a publish
 * stopped before every instance was rewritten, a conversion rule was fixed
 * since, or a table-storage version was published before the flow named its
 * tables. Renders nothing for a flow that neither names tables nor publishes
 * a table-storage version.
 */
export function FormStoragePanel({ flowId, publishPermission }: FormStoragePanelProps) {
  const api = useFlowApi();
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

  const formStorage = graph?.formStorage;
  const published = versions?.find(version => version.status === "published");
  const publishesTable = published?.storageMode === "table";

  if (!formStorage) {
    return publishesTable
      ? (
          <Alert
            showIcon
            title={`当前发布的 v${published.version} 使用独立表存储，但流程尚未填写存储表名，存储表没有建出。重新设计流程，在表单设计中填写存储表名后发布，即可建出。`}
            type="warning"
          />
        )
      : null;
  }

  const mirrored = versions?.find(version => version.id === formStorage.versionId);

  return (
    <Stack gap={8}>
      <Flex align="center" gap="middle" justify="space-between" wrap="wrap">
        <Flex align="center" gap="small" wrap="wrap">
          <Text type="secondary">存储表</Text>
          <Text code>{`apv_form_${formStorage.tableName}`}</Text>

          <Text type="secondary">
            {formStorageState(formStorage.versionId, mirrored, published)}
          </Text>
        </Flex>

        {publishesTable && (
          <OperationButton
            confirmable
            confirmDescription="将按当前发布版本的结构重新建出存储表，并写入所有审批单的数据，期间报表查询会短暂无数据。确定重建？"
            requiredPermissions={publishPermission}
            onClick={async () => {
              try {
                const report = await rebuild.mutateAsync({ flowId });
                const message = `存储表已重建，写入 ${report.instanceCount} 条审批单`;

                if (report.failures.length > 0) {
                  showWarningMessage(`${message}；${report.failures.length} 个字段有无法转换的值，已写为空`);
                } else {
                  showSuccessMessage(message);
                }
              } catch {
                /* surfaced by the http client */
              }
            }}
          >
            重建存储表
          </OperationButton>
        )}
      </Flex>

      {formStorage.isStale && (
        <Alert
          showIcon
          title="存储表的结构已调整，但审批单数据尚未全部重新写入（上次发布中断）。再次发布未完成的版本，或重建存储表，即可补齐。"
          type="warning"
        />
      )}
    </Stack>
  );
}

/**
 * What the storage tables stand for: the version they mirror, or why there
 * are none yet.
 */
function formStorageState(
  versionId: string | null | undefined,
  mirrored: FlowVersionSummary | undefined,
  published: FlowVersionSummary | undefined
): string {
  if (versionId) {
    return `按 ${mirrored ? `v${mirrored.version}` : "已发布版本"} 的结构建出`;
  }

  return published?.storageMode === "table"
    ? `尚未建出，可按当前发布的 v${published.version} 重建`
    : "尚未建出，发布独立表存储的版本时建出";
}
