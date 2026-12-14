import type { LicenseSummary } from "../types";

import { HTTP_CLIENT } from "@vef-framework-react/core";

import { createTestApiClient, render, screen } from "../../test-utils";
import { LicensedTo } from "./licensed-to";

function renderWithSummary(summary: LicenseSummary) {
  const apiClient = createTestApiClient();
  vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
    .mockImplementation(() => Promise.resolve({ data: summary }));

  render(<LicensedTo />, { apiClient });
}

describe("LicensedTo", () => {
  afterEach(() => vi.restoreAllMocks());

  it("names the licensee", async () => {
    renderWithSummary({
      state: "active",
      productName: "医院管理平台",
      licensee: "某市第一人民医院"
    });

    expect(await screen.findByText("授权单位：某市第一人民医院")).toBeInTheDocument();
  });

  it("says when there is no license", async () => {
    renderWithSummary({ state: "missing", productName: "医院管理平台" });

    expect(await screen.findByText("未授权")).toBeInTheDocument();
  });
});
