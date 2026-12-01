import type { PaginatedQueryParams } from "@vef-framework-react/components";

import { SYMBOL_PAGINATION, SYMBOL_SORT } from "@vef-framework-react/components";

import { toCrudReadMeta } from "./query";

describe("toCrudReadMeta", () => {
  it("folds search filters, pagination, and sort into one meta object without symbols", () => {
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
      keyword: "dept",
      [SYMBOL_SORT]: []
    } as PaginatedQueryParams<{ keyword?: string }>;

    expect(toCrudReadMeta(queryParams)).toEqual({ keyword: "dept" });
  });
});
