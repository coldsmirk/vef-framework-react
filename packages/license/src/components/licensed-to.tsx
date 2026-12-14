import { Text } from "@vef-framework-react/components";

import { useLicenseSummary } from "../hooks";

/**
 * Names the organization the deployment is licensed to, for the sign-in page
 * and the layout footer, where a copied installation shows at a glance.
 */
export function LicensedTo() {
  const summary = useLicenseSummary();

  if (!summary) {
    return null;
  }

  return <Text type="secondary">{summary.licensee ? `授权单位：${summary.licensee}` : "未授权"}</Text>;
}
