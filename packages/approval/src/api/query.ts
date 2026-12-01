import type { PaginatedQueryParams } from "@vef-framework-react/components";
import type { AnyObject } from "@vef-framework-react/shared";

import { SYMBOL_PAGINATION, SYMBOL_SORT } from "@vef-framework-react/components";

/**
 * Fold ProTable's symbol-keyed pagination into the flat `page` / `pageSize`
 * request `params` shape used by custom approval RPC queries (`find_flows`,
 * `approval/my.*`, `approval/admin.*`). Unlike CRUD read endpoints (which use
 * `toCrudReadMeta` from `@vef-framework-react/components` to send `page` /
 * `size` / `sort` in `meta`), these approval actions decode `page` and
 * `pageSize` directly from `params`.
 */
export function toApprovalPagedParams<TSearch extends AnyObject>(
  queryParams: PaginatedQueryParams<TSearch>
): Omit<PaginatedQueryParams<TSearch>, typeof SYMBOL_PAGINATION | typeof SYMBOL_SORT> & {
  page?: number;
  pageSize?: number;
} {
  const {
    [SYMBOL_PAGINATION]: pagination,
    [SYMBOL_SORT]: sort,
    ...params
  } = queryParams;

  void sort;

  return {
    ...params,
    page: pagination?.page,
    pageSize: pagination?.size
  };
}
