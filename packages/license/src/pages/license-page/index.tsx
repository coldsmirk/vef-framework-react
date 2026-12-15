import type { License, LicenseStatus } from "../../types";

import { Alert, Button, Icon, Page, PermissionGate } from "@vef-framework-react/components";
import { useQuery } from "@vef-framework-react/core";
import { FileKeyIcon, RotateCwIcon } from "lucide-react";
import { useState } from "react";

import { useLicenseApi } from "../../api";
import { isLicenseUsable } from "../../components/license-state";
import { LICENSE_PERMISSIONS } from "../../permissions";
import { DeploymentCodeChip } from "./deployment-code";
import { EntitlementTiles } from "./entitlement-tiles";
import { ImportDialog, ImportPanel } from "./import-panel";
import { StatusCard } from "./status-card";
import {
  bodyTextCss,
  fillCss,
  headerActionsCss,
  headerCss,
  pageCss,
  renewCss,
  renewHeaderCss,
  renewTextCss,
  restartNoticeCss,
  scrollFitCss,
  sectionTitleCss,
  subtitleCss,
  titleCss
} from "./styles";
import { UnlicensedView } from "./unlicensed-view";

interface LicensedViewProps {
  status: LicenseStatus;
  license: License;
  canImport: boolean;
}

/**
 * A stored license that no longer works: what it was, and how to replace it.
 */
function RenewCard({ status, canImport }: { status: LicenseStatus; canImport: boolean }) {
  return (
    <section css={renewCss}>
      <div css={renewHeaderCss}>
        <div css={renewTextCss}>
          <h3 css={sectionTitleCss}>导入新授权</h3>

          <p css={bodyTextCss}>
            {canImport
              ? "将部署码提供给厂商申请新的授权文件，导入后立即恢复使用。"
              : "请将部署码提供给系统管理员，由管理员向厂商申请并导入新的授权文件。"}
          </p>
        </div>

        <DeploymentCodeChip code={status.deploymentCode} />
      </div>

      {canImport && <ImportPanel />}
    </section>
  );
}

function LicensedView({
  status,
  license,
  canImport
}: LicensedViewProps) {
  const [importing, setImporting] = useState(false);
  const usable = isLicenseUsable(status.state);
  const renewing = status.state === "expiring" || status.state === "grace";

  return (
    <div css={scrollFitCss}>
      <div css={pageCss}>
        <header css={headerCss}>
          <div>
            <h1 css={titleCss}>系统授权</h1>
            <p css={subtitleCss}>本部署的授权状态与可用应用</p>
          </div>

          {usable && (
            <div css={headerActionsCss}>
              <DeploymentCodeChip code={status.deploymentCode} />

              {canImport && (
                <Button
                  icon={<Icon component={FileKeyIcon} />}
                  type={renewing ? "primary" : "default"}
                  onClick={() => setImporting(true)}
                >
                  {renewing ? "导入续期授权" : "导入授权"}
                </Button>
              )}
            </div>
          )}
        </header>

        {status.restartRequired && (
          <Alert
            showIcon
            css={restartNoticeCss}
            icon={<Icon component={RotateCwIcon} />}
            title="授权的应用范围已变化，重启服务后完全生效。"
            type="warning"
          />
        )}

        <StatusCard license={license} status={status} />
        {!usable && <RenewCard canImport={canImport} status={status} />}
        {status.entitlements.length > 0 && <EntitlementTiles status={status} />}
        {canImport && <ImportDialog deploymentCode={status.deploymentCode} open={importing} onClose={() => setImporting(false)} />}
      </div>
    </div>
  );
}

/**
 * The license page: what the deployment is licensed for, the deployment code a
 * license is applied for with, and — for those allowed — the import.
 */
export function LicensePage() {
  const { getLicenseStatus } = useLicenseApi();
  const { data: status, error } = useQuery({ queryFn: getLicenseStatus, queryKey: [getLicenseStatus.key] });
  const license = status?.license;

  if (status && !license) {
    // Not the scrollable page: its scroll area sizes the content to itself, so
    // the empty state could not stand in the middle of the room it has.
    return (
      <Page>
        <div css={fillCss}>
          <PermissionGate requiredPermissions={LICENSE_PERMISSIONS.import}>
            {canImport => <UnlicensedView canImport={canImport} status={status} />}
          </PermissionGate>
        </div>
      </Page>
    );
  }

  return (
    <Page scrollable>
      {error && (
        <div css={pageCss}>
          <Alert showIcon title={error.message} type="error" />
        </div>
      )}

      {status && license && (
        <PermissionGate requiredPermissions={LICENSE_PERMISSIONS.import}>
          {canImport => <LicensedView canImport={canImport} license={license} status={status} />}
        </PermissionGate>
      )}
    </Page>
  );
}
