import type { PaginationParams } from "@vef-framework-react/core";
import type { AnyObject } from "@vef-framework-react/shared";

import type { OrderSpec } from "../_base/types";
import type { PaginatedQueryParams, QueryParams } from "./types";

import { SYMBOL_PAGINATION, SYMBOL_SORT } from "../_base/constants";

/**
 * Plain `meta` payload accepted by backend CRUD read endpoints (`find_page`,
 * `find_all`, `find_one`, `find_tree`): search filters beside optional
 * pagination (`page` / `size`) and non-empty `sort` order specs, with all
 * ProTable symbols stripped.
 */
export type CrudReadMeta<TSearch extends AnyObject>
  = Omit<TSearch, typeof SYMBOL_PAGINATION | typeof SYMBOL_SORT>
    & Partial<PaginationParams>
    & { sort?: OrderSpec[] };

/**
 * Fold ProTable's symbol-keyed pagination (`SYMBOL_PAGINATION`) and sort specs
 * (`SYMBOL_SORT`) alongside plain search filters into the request `meta` object
 * expected by backend CRUD read endpoints (`find_page`, `find_all`, …).
 */
export function toCrudReadMeta<TSearch extends AnyObject>(
  queryParams: PaginatedQueryParams<TSearch> | QueryParams<TSearch>
): CrudReadMeta<TSearch> {
  const {
    [SYMBOL_PAGINATION]: pagination,
    [SYMBOL_SORT]: sort,
    ...search
  } = queryParams as PaginatedQueryParams<TSearch>;

  return {
    ...search,
    ...pagination,
    ...sort !== undefined && sort.length > 0 && { sort }
  };
}
