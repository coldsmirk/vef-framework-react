import type { License, LicenseStatus } from "../../types";

import { Icon } from "@vef-framework-react/components";
import { Building2Icon } from "lucide-react";
import { useId } from "react";

import { formatLicenseTime, isLicenseUsable } from "../../components/license-state";
import { elapsedShare, formatLicenseDate, headlineOf, toneColors } from "./model";
import {
  cardCss,
  factCodeCss,
  factCss,
  factLabelCss,
  factsCss,
  factValueCss,
  heroIconCss,
  heroLicenseeCss,
  heroMainCss,
  heroMetaCss,
  heroMetaIconCss,
  heroNoteCss,
  heroProductCss,
  heroReasonCss,
  heroTextCss,
  heroTitleCss,
  heroTopCss,
  metricCss,
  metricLabelCss,
  metricNumberCss,
  metricUnitCss,
  metricValueCss,
  termCss,
  termFillCss,
  termLabelsCss,
  termTrackCss
} from "./styles";

interface Fact {
  label: string;
  value: string | number;
  code?: boolean;
}

function factsOf(status: LicenseStatus, license: License): Fact[] {
  const facts: Fact[] = [{ label: "到期时间", value: license.expiresAt ? formatLicenseTime(license.expiresAt) : "永久" }];

  if (status.graceEndsAt) {
    facts.push({ label: "宽限期至", value: formatLicenseTime(status.graceEndsAt) });
  }

  if (license.maintenanceExpiresAt) {
    facts.push({ label: "维保截止", value: formatLicenseTime(license.maintenanceExpiresAt) });
  }

  facts.push(
    { label: "签发时间", value: formatLicenseTime(license.issuedAt) },
    { label: "导入时间", value: formatLicenseTime(status.importedAt) },
    {
      label: "授权编号",
      value: license.id,
      code: true
    }
  );

  const limits = Object.entries(license.limits ?? {});

  for (const [name, value] of limits) {
    facts.push({ label: name, value });
  }

  return facts;
}

/**
 * How far into its term the license is, while the term is still running:
 * past expiry the bar would only repeat the title.
 */
function TermBar({ status, license }: { status: LicenseStatus; license: License }) {
  const share = elapsedShare(license, status.checkedAt);

  if (share === undefined || share >= 1 || !license.expiresAt) {
    return null;
  }

  const percent = Math.round(share * 100);

  return (
    <div css={termCss}>
      <div
        aria-label="授权期限已过去的比例"
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={percent}
        css={termTrackCss}
        role="progressbar"
      >
        <div css={termFillCss} style={{ width: `${Math.max(share * 100, 1.5)}%`, background: toneColors(status.state).solid }} />
      </div>

      <div css={termLabelsCss}>
        <span>
          {formatLicenseDate(license.issuedAt)}
          {" "}
          签发
        </span>

        <span>
          {formatLicenseDate(license.expiresAt)}
          {" "}
          到期
        </span>
      </div>
    </div>
  );
}

export interface StatusCardProps {
  status: LicenseStatus;
  license: License;
}

/**
 * The state of a stored license and the facts it rests on.
 */
export function StatusCard({ status, license }: StatusCardProps) {
  const titleId = useId();
  const headline = headlineOf(status, license);
  const tone = toneColors(status.state);
  const showReason = !isLicenseUsable(status.state) && status.state !== "expired" && status.reason;

  return (
    <section aria-labelledby={titleId} css={cardCss}>
      <div css={heroTopCss}>
        <div css={heroMainCss}>
          <span css={heroIconCss} style={{ background: tone.background, color: tone.text }}>
            <Icon component={headline.icon} fontSize={20} strokeWidth={1.75} />
          </span>

          <div css={heroTextCss}>
            <h2 css={heroTitleCss} id={titleId}>{headline.title}</h2>

            <p css={heroMetaCss}>
              <Icon component={Building2Icon} css={heroMetaIconCss} fontSize={13} strokeWidth={1.75} />
              <span css={heroLicenseeCss}>{license.licensee}</span>
              <span css={heroProductCss}>{status.productName}</span>
            </p>

            {headline.note && <p css={heroNoteCss} style={{ color: tone.text }}>{headline.note}</p>}
            {showReason && <p css={heroReasonCss}>{status.reason}</p>}
          </div>
        </div>

        {headline.countdown && (
          <div css={metricCss}>
            <div css={metricLabelCss}>{headline.countdown.label}</div>

            <div css={metricValueCss}>
              <span css={metricNumberCss}>{headline.countdown.days}</span>
              <span css={metricUnitCss}>天</span>
            </div>
          </div>
        )}
      </div>

      <TermBar license={license} status={status} />

      <dl css={factsCss}>
        {factsOf(status, license).map(fact => (
          <div key={fact.label} css={factCss}>
            <dt css={factLabelCss}>{fact.label}</dt>
            <dd css={[factValueCss, fact.code && factCodeCss]}>{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
