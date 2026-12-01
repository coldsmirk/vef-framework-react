import type { ReactElement } from "react";

import type { FormApiStatus } from "../../types";

import { Tag } from "@vef-framework-react/components";

import { statusCellCss, statusHintCss } from "./styles";

interface StatusMeta {
  label: string;
  color: "success" | "warning" | "error";
  description?: string;
}

export const FORM_API_STATUS_META: Record<FormApiStatus, StatusMeta> = {
  ok: {
    label: "正常",
    color: "success"
  },
  operation_missing: {
    label: "接口缺失",
    color: "error",
    description: "接口已下线或改名"
  },
  not_read_only: {
    label: "非只读",
    color: "error",
    description: "接口已取消只读声明"
  },
  params_stale: {
    label: "参数过期",
    color: "warning",
    description: "部分开放参数已不在接口中"
  }
};

export function FormApiStatusBadge({ status }: { status: FormApiStatus }): ReactElement {
  const meta = FORM_API_STATUS_META[status];

  return (
    <div css={statusCellCss}>
      <Tag color={meta.color}>{meta.label}</Tag>
      {meta.description !== undefined && <span css={statusHintCss}>{meta.description}</span>}
    </div>
  );
}
