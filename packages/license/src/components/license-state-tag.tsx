import type { LicenseState } from "../types";

import { Tag } from "@vef-framework-react/components";

import { LICENSE_STATE_COLORS, LICENSE_STATE_LABELS } from "./license-state";

export interface LicenseStateTagProps {
  state: LicenseState;
}

export function LicenseStateTag({ state }: LicenseStateTagProps) {
  return <Tag color={LICENSE_STATE_COLORS[state]}>{LICENSE_STATE_LABELS[state]}</Tag>;
}
