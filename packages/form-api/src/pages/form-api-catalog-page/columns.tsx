import type { TableColumn } from "@vef-framework-react/components";

import type { FormApiEntry } from "../../types";

import { Switch, Tag, Text } from "@vef-framework-react/components";
import { shouldUpdateByKeys } from "@vef-framework-react/shared";

import { formatEndpoint } from "./model";
import { FormApiStatusBadge } from "./status";
import {
  cellPrimaryCss,
  cellSecondaryCss,
  cellStackCss,
  codeTextCss,
  endpointCellCss,
  mutedCodeTextCss,
  tableCellFillCss
} from "./styles";

interface BuildColumnsOptions {
  canManage: boolean;
  togglingId: string | null;
  onToggleEnabled: (entry: FormApiEntry, nextEnabled: boolean) => void;
}

export function buildFormApiColumns({
  canManage,
  onToggleEnabled,
  togglingId
}: BuildColumnsOptions): Array<TableColumn<FormApiEntry>> {
  return [
    {
      title: "分组",
      dataIndex: "groupName",
      width: 100,
      render: (value: string | undefined) => value ? <Tag>{value}</Tag> : <Text type="secondary">未分组</Text>
    },
    {
      title: "名称",
      dataIndex: "label",
      width: 230,
      shouldCellUpdate: shouldUpdateByKeys("label", "description"),
      render: (_value, row) => (
        <div css={[cellStackCss, tableCellFillCss]}>
          <span css={cellPrimaryCss} title={row.label}>{row.label}</span>

          {row.description
            && <span css={cellSecondaryCss} title={row.description}>{row.description}</span>}
        </div>
      )
    },
    {
      title: "接口",
      dataIndex: "resource",
      width: 240,
      shouldCellUpdate: shouldUpdateByKeys("resource", "action", "version"),
      render: (_value, row) => {
        const endpoint = formatEndpoint(row.resource, row.action);

        return (
          <div css={[endpointCellCss, tableCellFillCss]}>
            <span css={codeTextCss} title={endpoint}>{endpoint}</span>
            <Tag>{row.version || "v1"}</Tag>
          </div>
        );
      }
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 165,
      render: (_value, row) => <FormApiStatusBadge status={row.status} />
    },
    {
      title: "启用",
      dataIndex: "isEnabled",
      width: 76,
      align: "center",
      shouldCellUpdate: () => true,
      render: (_value, row) => {
        const cannotEnable = !row.isEnabled
          && (row.status === "operation_missing" || row.status === "not_read_only");

        return (
          <Switch
            aria-label={`启用 ${row.label}`}
            checked={row.isEnabled}
            disabled={!canManage || cannotEnable}
            loading={togglingId === row.id}
            size="small"
            onChange={checked => onToggleEnabled(row, checked)}
          />
        );
      }
    },
    {
      title: "排序",
      dataIndex: "sortOrder",
      width: 68,
      align: "center"
    },
    {
      title: "所需权限",
      dataIndex: "permission",
      width: 165,
      render: (value: string | undefined) => value ? <span css={mutedCodeTextCss}>{value}</span> : <Text type="secondary">无</Text>
    }
  ];
}
