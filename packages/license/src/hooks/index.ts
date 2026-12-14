import type { LicenseSummary } from "../types";

import { useQuery } from "@vef-framework-react/core";

import { useLicenseApi } from "../api";

/**
 * Reads the public license summary, available before sign-in.
 */
export function useLicenseSummary(): LicenseSummary | undefined {
  const { getLicenseSummary } = useLicenseApi();
  const { data } = useQuery({ queryFn: getLicenseSummary, queryKey: [getLicenseSummary.key] });

  return data;
}
