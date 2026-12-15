import type { EntitlementStatus, LicenseStatus } from "../../types";

import { useId } from "react";

import { isLicenseUsable, LICENSE_STATE_LABELS } from "../../components/license-state";
import { formatLicenseDate, toneColors } from "./model";
import {
  dotCss,
  monogramCss,
  monogramIdleCss,
  sectionCountCss,
  sectionHeaderCss,
  sectionNoteCss,
  sectionTitleCss,
  tileCss,
  tileMetaCss,
  tileNameCss,
  tileNameIdleCss,
  tilesCss,
  tileTextCss
} from "./styles";

function EntitlementTile({ entitlement, showExpiry }: { entitlement: EntitlementStatus; showExpiry: boolean }) {
  const usable = isLicenseUsable(entitlement.state);
  const tone = toneColors(entitlement.state);

  return (
    <li css={tileCss}>
      <span aria-hidden css={[monogramCss, !usable && monogramIdleCss]}>{entitlement.code.toUpperCase()}</span>

      <div css={tileTextCss}>
        <div css={[tileNameCss, !usable && tileNameIdleCss]}>{entitlement.known ? entitlement.name : entitlement.code}</div>

        <div css={tileMetaCss}>
          <span css={dotCss} style={{ background: tone.solid }} />
          <span style={usable ? undefined : { color: tone.text }}>{usable ? LICENSE_STATE_LABELS[entitlement.state] : "已停用"}</span>
          {showExpiry && <span>{entitlement.expiresAt ? `· 至 ${formatLicenseDate(entitlement.expiresAt)}` : "· 永久"}</span>}
          {!entitlement.known && <span>· 当前版本未包含</span>}
        </div>
      </div>
    </li>
  );
}

function noteOf(status: LicenseStatus, sharedExpiry: boolean): string | undefined {
  if (status.state === "grace") {
    return "宽限期结束后停用";
  }

  if (!isLicenseUsable(status.state)) {
    return "导入新授权后恢复";
  }

  if (!sharedExpiry) {
    return undefined;
  }

  const expiresAt = status.license?.expiresAt;

  return expiresAt ? `均随授权于 ${formatLicenseDate(expiresAt)} 到期` : "均为永久授权";
}

/**
 * The catalog items the license grants, each with its own state.
 */
export function EntitlementTiles({ status }: { status: LicenseStatus }) {
  const titleId = useId();
  const expiresAt = status.license?.expiresAt;
  const sharedExpiry = status.entitlements.every(entitlement => entitlement.expiresAt === expiresAt);
  const note = noteOf(status, sharedExpiry);

  return (
    <section aria-labelledby={titleId}>
      <div css={sectionHeaderCss}>
        <h3 css={sectionTitleCss} id={titleId}>
          {isLicenseUsable(status.state) ? "已授权应用" : "授权应用"}
          <span css={sectionCountCss}>{status.entitlements.length}</span>
        </h3>

        {note && <p css={sectionNoteCss}>{note}</p>}
      </div>

      <ul css={tilesCss}>
        {status.entitlements.map(entitlement => <EntitlementTile key={entitlement.code} entitlement={entitlement} showExpiry={!sharedExpiry} />)}
      </ul>
    </section>
  );
}
