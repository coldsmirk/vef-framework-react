import type { PaginatedQueryParams } from "@vef-framework-react/components";

import { SYMBOL_PAGINATION, SYMBOL_SORT } from "@vef-framework-react/components";

import { toApprovalPagedParams } from "./query";

describe("toApprovalPagedParams", () => {
  it("flattens pagination into page and pageSize inside params while stripping ProTable symbols", () => {
    const queryParams = {
      status: "pending",
      [SYMBOL_PAGINATION]: { page: 2, size: 20 },
      [SYMBOL_SORT]: [{ column: "created_at", direction: "desc" as const }]
    } as PaginatedQueryParams<{ status: string }>;

    const params = toApprovalPagedParams(queryParams);

    expect(params).toEqual({
      status: "pending",
      page: 2,
      pageSize: 20
    });
    expect(Object.getOwnPropertySymbols(params)).toHaveLength(0);
  });

  it("preserves filters with undefined page and pageSize when pagination is absent", () => {
    const queryParams = { status: "pending" } as PaginatedQueryParams<{ status: string }>;

    expect(toApprovalPagedParams(queryParams)).toEqual({
      status: "pending",
      page: undefined,
      pageSize: undefined
    });
  });
});
