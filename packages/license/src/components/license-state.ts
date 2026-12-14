import type { LicenseState } from "../types";

import dayjs from "dayjs";

export const LICENSE_STATE_LABELS: Readonly<Record<LicenseState, string>> = {
  missing: "未导入授权",
  invalid: "授权文件无效",
  product_mismatch: "授权不属于本产品",
  deployment_mismatch: "授权不属于本部署",
  maintenance_expired: "维保已到期",
  clock_rollback: "系统时间异常",
  active: "有效",
  expiring: "即将到期",
  grace: "宽限期",
  expired: "已到期"
};

export const LICENSE_STATE_COLORS: Readonly<Record<LicenseState, string>> = {
  missing: "default",
  invalid: "error",
  product_mismatch: "error",
  deployment_mismatch: "error",
  maintenance_expired: "error",
  clock_rollback: "error",
  active: "success",
  expiring: "warning",
  grace: "orange",
  expired: "error"
};

/**
 * Whether licensed features work in this state.
 */
export function isLicenseUsable(state: LicenseState): boolean {
  return state === "active" || state === "expiring" || state === "grace";
}

/**
 * Formats a license instant for display, or a dash when there is none.
 */
export function formatLicenseTime(value?: string): string {
  return value ? dayjs(value).format("YYYY-MM-DD HH:mm") : "—";
}
