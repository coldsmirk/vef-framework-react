import type { LicenseStatus } from "../../types";

import { Button, Icon } from "@vef-framework-react/components";
import { ChevronRightIcon, CopyIcon, KeyRoundIcon, ShieldAlertIcon } from "lucide-react";

import { LICENSE_STATE_LABELS } from "../../components/license-state";
import { copyDeploymentCode } from "./deployment-code";
import { ImportPanel } from "./import-panel";
import {
  codeBlockCss,
  codeBlockValueCss,
  codeRowCss,
  emptyCardCss,
  emptyCss,
  emptyHeadCss,
  emptyIconCss,
  emptyIconDangerCss,
  emptyImportCss,
  emptyInnerCss,
  emptyTextCss,
  emptyTitleCss,
  factLabelCss,
  heroReasonCss,
  stepArrowCss,
  stepCss,
  stepNumberCss,
  stepsCss
} from "./styles";

const STEPS = ["复制部署码", "发给厂商申请授权", "导入授权文件"];

export interface UnlicensedViewProps {
  status: LicenseStatus;
  canImport: boolean;
}

/**
 * The page while no license is stored, or none that could be read: everything
 * on it leads to importing one.
 */
export function UnlicensedView({ status, canImport }: UnlicensedViewProps) {
  const missing = status.state === "missing";
  const next = canImport
    ? "将部署码提供给厂商申请授权，收到授权文件后在下方导入即可启用。"
    : "请将部署码提供给系统管理员，由管理员申请并导入授权文件。";

  return (
    <div css={emptyCss}>
      <div css={emptyInnerCss}>
        <div css={emptyHeadCss}>
          <span css={[emptyIconCss, !missing && emptyIconDangerCss]}>
            <Icon component={missing ? KeyRoundIcon : ShieldAlertIcon} fontSize={23} strokeWidth={1.6} />
          </span>

          <h1 css={emptyTitleCss}>{missing ? "系统尚未授权" : LICENSE_STATE_LABELS[status.state]}</h1>

          <p css={emptyTextCss}>
            {status.productName}
            的业务应用暂不可用。
            {next}
          </p>

          {!missing && status.reason && <p css={heroReasonCss}>{status.reason}</p>}

          {canImport && (
            <ol css={stepsCss}>
              {STEPS.map((step, index) => (
                <li key={step} css={stepCss}>
                  <span css={stepNumberCss}>{index + 1}</span>
                  {step}
                  {index < STEPS.length - 1 && <Icon component={ChevronRightIcon} css={stepArrowCss} />}
                </li>
              ))}
            </ol>
          )}
        </div>

        <div css={emptyCardCss}>
          <div css={codeRowCss}>
            <div css={codeBlockCss}>
              <div css={factLabelCss}>本部署的部署码</div>
              <code css={codeBlockValueCss}>{status.deploymentCode}</code>
            </div>

            <Button icon={<Icon component={CopyIcon} />} onClick={() => copyDeploymentCode(status.deploymentCode)}>复制</Button>
          </div>

          {canImport && (
            <div css={emptyImportCss}>
              <ImportPanel />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
