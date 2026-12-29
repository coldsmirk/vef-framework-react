import { IconButton, showSuccessMessage, showWarningMessage } from "@vef-framework-react/components";
import { copyText } from "@vef-framework-react/shared";
import { CopyIcon } from "lucide-react";

import { codeChipCss, codeChipLabelCss, codeChipValueCss } from "./styles";

/**
 * Copies the deployment code, saying whether it worked: a code that silently
 * failed to copy would be pasted to the vendor as something else.
 */
export function copyDeploymentCode(code: string): void {
  copyText(code).then(
    () => showSuccessMessage("已复制部署码"),
    () => showWarningMessage("复制失败，请手动选中部署码复制")
  );
}

export interface DeploymentCodeChipProps {
  code: string;
  className?: string;
}

/**
 * The deployment code in one line, with its copy action.
 */
export function DeploymentCodeChip({ code, className }: DeploymentCodeChipProps) {
  return (
    <div className={className} css={codeChipCss}>
      <span css={codeChipLabelCss}>部署码</span>
      <code css={codeChipValueCss} title={code}>{code}</code>

      <IconButton
        aria-label="复制部署码"
        icon={<CopyIcon />}
        size="small"
        tip="复制部署码"
        onClick={() => copyDeploymentCode(code)}
      />
    </div>
  );
}
