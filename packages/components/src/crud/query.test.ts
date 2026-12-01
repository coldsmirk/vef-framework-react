import type { PaginatedQueryParams, QueryParams } from "./types";

import { SYMBOL_PAGINATION, SYMBOL_SORT } from "../_base/constants";
import { toCrudReadMeta } from "./query";

describe("crud/toCrudReadMeta", () => {
  it("folds search filters, pagination, and sort specs into one meta object without symbols", () => {
    const queryParams = {
      keyword: "employee",
      groupName: "HR",
      isEnabled: true,
      [SYMBOL_PAGINATION]: { page: 2, size: 20 },
      [SYMBOL_SORT]: [{ column: "sort_order", direction: "asc" as const }]
    } as PaginatedQueryParams<{ keyword?: string; groupName?: string; isEnabled?: boolean }>;

    const meta = toCrudReadMeta(queryParams);

    expect(meta).toEqual({
      keyword: "employee",
      groupName: "HR",
      isEnabled: true,
      page: 2,
      size: 20,
      sort: [{ column: "sort_order", direction: "asc" }]
    });
    expect(Object.getOwnPropertySymbols(meta)).toHaveLength(0);
  });

  it("omits empty sort arrays and keeps plain filters when pagination is absent", () => {
    const queryParams = {
      status: "active",
      [SYMBOL_SORT]: []
    } as PaginatedQueryParams<{ status: string }>;

    const meta = toCrudReadMeta(queryParams);

    expect(meta).toEqual({ status: "active" });
    expect(Object.getOwnPropertySymbols(meta)).toHaveLength(0);
  });

  it("folds filters and sort specs from non-paginated QueryParams", () => {
    const queryParams = {
      status: "active",
      [SYMBOL_SORT]: [{ column: "created_at", direction: "desc" as const }]
    } as QueryParams<{ status: string }>;

    const meta = toCrudReadMeta(queryParams);

    expect(meta).toEqual({
      status: "active",
      sort: [{ column: "created_at", direction: "desc" }]
    });
    expect(Object.getOwnPropertySymbols(meta)).toHaveLength(0);
  });
});
