import type { LucideIcon } from "lucide-react";

import type { LicenseTone } from "../../components/license-state";
import type { License, LicenseState, LicenseStatus } from "../../types";

import { globalCssVars } from "@vef-framework-react/components";
import dayjs from "dayjs";
import {
  CalendarClockIcon,
  HourglassIcon,
  KeyRoundIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  ShieldXIcon
} from "lucide-react";

import { formatLicenseTime, LICENSE_STATE_LABELS, LICENSE_STATE_TONES } from "../../components/license-state";

export interface ToneColors {
  /**
   * Text and glyphs on the page or on the tone's background.
   */
  text: string;
  background: string;
  /**
   * Dots and bars.
   */
  solid: string;
}

/**
 * A state color made readable as text: the theme's text tokens for these
 * colors are the colors themselves, too light for running text on a light
 * surface, so it is taken towards the ink the page sets (`--vef-license-ink`,
 * black in light mode, white in dark).
 */
function inkOf(color: string): string {
  return `color-mix(in srgb, ${color} 65%, var(--vef-license-ink, #000))`;
}

const TONE_COLORS: Readonly<Record<LicenseTone, ToneColors>> = {
  success: {
    text: inkOf(globalCssVars.colorSuccess),
    background: globalCssVars.colorSuccessBg,
    solid: globalCssVars.colorSuccess
  },
  attention: {
    text: inkOf(globalCssVars.gold6),
    background: globalCssVars.gold1,
    solid: globalCssVars.gold6
  },
  warning: {
    text: inkOf(globalCssVars.colorWarning),
    background: globalCssVars.colorWarningBg,
    solid: globalCssVars.colorWarning
  },
  danger: {
    text: inkOf(globalCssVars.colorError),
    background: globalCssVars.colorErrorBg,
    solid: globalCssVars.colorError
  },
  neutral: {
    text: globalCssVars.colorTextSecondary,
    background: globalCssVars.colorFillTertiary,
    solid: globalCssVars.colorTextQuaternary
  }
};

export function toneColors(state: LicenseState): ToneColors {
  return TONE_COLORS[LICENSE_STATE_TONES[state]];
}

/**
 * Whole days from `from` until `to`, a part of a day counting as one, never
 * below zero.
 */
export function daysUntil(from: string, to: string): number {
  const days = dayjs(to).diff(dayjs(from), "day", true);

  return Math.max(0, Math.ceil(days));
}

export function formatLicenseDate(value: string): string {
  return dayjs(value).format("YYYY-MM-DD");
}

/**
 * The share of the license term elapsed at `now`, from 0 at issue to 1 at
 * expiry; undefined for a perpetual license.
 */
export function elapsedShare(license: License, now: string): number | undefined {
  if (!license.expiresAt) {
    return undefined;
  }

  const start = dayjs(license.issuedAt).valueOf();
  const span = dayjs(license.expiresAt).valueOf() - start;

  return span > 0 ? Math.min(1, Math.max(0, (dayjs(now).valueOf() - start) / span)) : 1;
}

export interface Countdown {
  label: string;
  days: number;
}

export interface LicenseHeadline {
  icon: LucideIcon;
  title: string;
  /**
   * What the state means for the deployment and what to do about it.
   */
  note?: string;
  countdown?: Countdown;
}

/**
 * What the status card says for a stored license in each state.
 */
export function headlineOf(status: LicenseStatus, license: License): LicenseHeadline {
  const { checkedAt, graceEndsAt } = status;
  const { expiresAt } = license;
  const untilExpiry = expiresAt ? { label: "距授权到期", days: daysUntil(checkedAt, expiresAt) } : undefined;

  switch (status.state) {
    case "active": {
      return {
        icon: ShieldCheckIcon,
        title: "授权有效",
        countdown: untilExpiry
      };
    }

    case "expiring": {
      const graceDays = expiresAt && graceEndsAt ? daysUntil(expiresAt, graceEndsAt) : 0;

      return {
        icon: CalendarClockIcon,
        title: "授权即将到期",
        note: graceDays > 0
          ? `到期后还有 ${graceDays} 天宽限期。请尽快联系厂商续期，导入续期授权即时生效。`
          : "请尽快联系厂商续期，导入续期授权即时生效。",
        countdown: untilExpiry
      };
    }

    case "grace": {
      return {
        icon: HourglassIcon,
        title: "授权已到期，处于宽限期",
        note: `业务应用仍可使用，宽限期于 ${formatLicenseTime(graceEndsAt)} 结束后将停用。`,
        countdown: graceEndsAt ? { label: "宽限期剩余", days: daysUntil(checkedAt, graceEndsAt) } : undefined
      };
    }

    case "expired": {
      return {
        icon: ShieldXIcon,
        title: "授权已到期",
        note: graceEndsAt
          ? `宽限期已于 ${formatLicenseTime(graceEndsAt)} 结束，业务应用已停用。导入新的授权文件即可恢复。`
          : "业务应用已停用。导入新的授权文件即可恢复。"
      };
    }

    case "deployment_mismatch": {
      return {
        icon: ShieldAlertIcon,
        title: LICENSE_STATE_LABELS.deployment_mismatch,
        note: "授权文件绑定的部署码与本部署不一致，业务应用已停用。请用本部署的部署码重新申请授权。"
      };
    }

    case "product_mismatch": {
      return {
        icon: ShieldAlertIcon,
        title: LICENSE_STATE_LABELS.product_mismatch,
        note: "授权文件不是为本产品签发的，业务应用已停用。请向厂商申请本产品的授权。"
      };
    }

    case "maintenance_expired": {
      return {
        icon: ShieldAlertIcon,
        title: LICENSE_STATE_LABELS.maintenance_expired,
        note: `维保已于 ${formatLicenseTime(license.maintenanceExpiresAt)} 到期，当前版本在维保到期后构建，不在授权范围内。请续签维保，或使用维保期内的版本。`
      };
    }

    case "clock_rollback": {
      return {
        icon: ShieldAlertIcon,
        title: LICENSE_STATE_LABELS.clock_rollback,
        note: "服务器时间早于此前记录的时间，授权已暂停。请校正服务器时间。"
      };
    }

    case "invalid": {
      return {
        icon: ShieldAlertIcon,
        title: LICENSE_STATE_LABELS.invalid,
        note: "授权文件无法使用，业务应用已停用。请重新导入厂商提供的授权文件。"
      };
    }

    case "missing": {
      return { icon: KeyRoundIcon, title: "系统尚未授权" };
    }
  }
}

/**
 * Copies text to the clipboard. The asynchronous clipboard exists only in
 * secure contexts, and deployments are often served over plain HTTP inside a
 * hospital network, so a selected text area and the copy command stand in
 * there.
 */
export async function copyText(text: string): Promise<void> {
  if (globalThis.isSecureContext && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();

  try {
    if (!document.execCommand("copy")) {
      throw new Error("copy command refused");
    }
  } finally {
    area.remove();
  }
}
