import type { LicenseSummary } from "../types";

import { Alert } from "@vef-framework-react/components";

import { useLicenseSummary } from "../hooks";
import { formatLicenseTime, LICENSE_STATE_LABELS } from "./license-state";

function noticeOf(summary: LicenseSummary): { type: "warning" | "error"; message: string } | undefined {
  switch (summary.state) {
    case "active": {
      return undefined;
    }

    case "expiring": {
      return { type: "warning", message: `系统授权将于 ${formatLicenseTime(summary.expiresAt)} 到期，请及时续期。` };
    }

    case "grace": {
      return {
        type: "error",
        message: `系统授权已于 ${formatLicenseTime(summary.expiresAt)} 到期，宽限期至 ${formatLicenseTime(summary.graceEndsAt)}，届时已授权的功能将停用，请尽快续期。`
      };
    }

    default: {
      return { type: "error", message: `${LICENSE_STATE_LABELS[summary.state]}：已授权的功能暂不可用，请联系管理员导入有效的授权文件。` };
    }
  }
}

/**
 * A banner for the application layout: silent while the license is active,
 * a reminder before expiry, and a warning once licensed features stop or are
 * about to stop working.
 */
export function LicenseNotice() {
  const summary = useLicenseSummary();
  const notice = summary ? noticeOf(summary) : undefined;

  return notice ? <Alert banner showIcon title={notice.message} type={notice.type} /> : null;
}
