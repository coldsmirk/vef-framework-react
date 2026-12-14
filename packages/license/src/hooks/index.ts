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

/**
 * Reports whether the license grants the catalog item `code` now, through the
 * item itself or an ancestor the license lists. A page that features sold
 * separately share uses it to leave out the parts of one not granted.
 *
 * It is `undefined` until the signed-in user's granted items have loaded, so a
 * caller can tell "not known yet" from "not granted".
 */
export function useLicensed(code: string): boolean | undefined {
  const { findGrantedItems } = useLicenseApi();
  const { data } = useQuery({ queryFn: findGrantedItems, queryKey: [findGrantedItems.key] });

  return data?.includes(code);
}
