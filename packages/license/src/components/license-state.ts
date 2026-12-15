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

/**
 * How a state reads at a glance: in force, worth attention before it lapses,
 * lapsed but still working, stopped, or never licensed.
 */
export type LicenseTone = "success" | "attention" | "warning" | "danger" | "neutral";

export const LICENSE_STATE_TONES: Readonly<Record<LicenseState, LicenseTone>> = {
  missing: "neutral",
  invalid: "danger",
  product_mismatch: "danger",
  deployment_mismatch: "danger",
  maintenance_expired: "danger",
  clock_rollback: "danger",
  active: "success",
  expiring: "attention",
  grace: "warning",
  expired: "danger"
};

const TONE_TAG_COLORS: Readonly<Record<LicenseTone, string>> = {
  success: "success",
  attention: "gold",
  warning: "warning",
  danger: "error",
  neutral: "default"
};

/**
 * The antd tag color of each state, following its tone.
 */
export const LICENSE_STATE_COLORS = Object.freeze(Object.fromEntries(
  Object.entries(LICENSE_STATE_TONES).map(([state, tone]) => [state, TONE_TAG_COLORS[tone]])
)) as Readonly<Record<LicenseState, string>>;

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
