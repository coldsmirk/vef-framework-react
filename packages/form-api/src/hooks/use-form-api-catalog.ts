import type { DataSourceApi } from "@vef-framework-react/form-editor";

import { useQuery } from "@vef-framework-react/core";

import { useFormApi } from "../api";

/**
 * Stable empty array returned while the catalog is loading or on fetch error,
 * preventing downstream `FormEditor` / `ApprovalPlugins` memo invalidations.
 */
const EMPTY_CATALOG: DataSourceApi[] = [];

/**
 * Options for {@link useFormApiCatalog}.
 */
export interface UseFormApiCatalogOptions {
  /**
   * Controls whether the catalog query runs. Defaults to `true`.
   */
  enabled?: boolean;
}

/**
 * Fetch the enabled, healthy form API catalog (`sys/form_api.find_catalog`) as
 * `DataSourceApi[]` for `FormEditor.dataSourceApis` or
 * `ApprovalPlugins.dataSourceApis`.
 *
 * Returns a referentially stable empty array while loading or when the request
 * fails so designer memoization is never churned by transient fallback arrays.
 */
export function useFormApiCatalog(options?: UseFormApiCatalogOptions): DataSourceApi[] {
  const api = useFormApi();
  const { data, isError } = useQuery({
    enabled: options?.enabled ?? true,
    meta: { shouldShowErrorFeedback: false },
    queryFn: api.findCatalog,
    queryKey: [api.findCatalog.key]
  });

  if (isError || !data) {
    return EMPTY_CATALOG;
  }

  return data;
}
