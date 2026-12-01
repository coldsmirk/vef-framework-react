import type { OrderSpec, PaginatedQueryParams } from "@vef-framework-react/components";
import type { AnyObject } from "@vef-framework-react/shared";

import { SYMBOL_PAGINATION, SYMBOL_SORT } from "@vef-framework-react/components";

/**
 * Framework RPC endpoint every `sys/form_api` request posts to.
 */
export const API_PATH = "/api";

/**
 * Fold ProTable's symbol-keyed pagination and sort specs alongside search
 * filters into the request `meta` object expected by CRUD read endpoints
 * (`find_page`) and `find_candidates`.
 */
export function toCrudReadMeta<TSearch extends AnyObject>(
  queryParams: PaginatedQueryParams<TSearch>
): Omit<PaginatedQueryParams<TSearch>, typeof SYMBOL_PAGINATION | typeof SYMBOL_SORT> & {
  page?: number;
  size?: number;
  sort?: OrderSpec[];
} {
  const {
    [SYMBOL_PAGINATION]: pagination,
    [SYMBOL_SORT]: sort,
    ...search
  } = queryParams;

  return {
    ...search,
    ...pagination,
    ...sort !== undefined && sort.length > 0 && { sort }
  };
}
