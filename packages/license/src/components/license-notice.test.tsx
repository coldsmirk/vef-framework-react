import type { ReactElement } from "react";

import type { LicenseSummary } from "../types";

import { HTTP_CLIENT } from "@vef-framework-react/core";

import { createTestApiClient, render, screen } from "../../test-utils";
import { LicenseNotice } from "./license-notice";
import { LicensedTo } from "./licensed-to";

function renderWithSummary(summary: LicenseSummary, ui: ReactElement) {
  const apiClient = createTestApiClient();
  vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
    .mockImplementation(() => Promise.resolve({ data: summary }));

  render(ui, { apiClient });
}

describe("LicenseNotice", () => {
  afterEach(() => vi.restoreAllMocks());

  it("stays silent while the license is active", async () => {
    renderWithSummary(
      {
        state: "active",
        productName: "医院管理平台",
        licensee: "某市第一人民医院"
      },
      <>
        <LicenseNotice />
        <LicensedTo />
      </>
    );

    // The licensee appearing proves the summary arrived, so the absent banner is a decision, not a pending load.
    expect(await screen.findByText("授权单位：某市第一人民医院")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reminds before expiry", async () => {
    renderWithSummary({
      state: "expiring",
      productName: "医院管理平台",
      expiresAt: "2027-01-10T23:59:59"
    }, <LicenseNotice />);

    expect(await screen.findByText(/系统授权将于 2027-01-10 23:59 到期/)).toBeInTheDocument();
  });

  it("warns during the grace period", async () => {
    renderWithSummary({
      state: "grace",
      productName: "医院管理平台",
      expiresAt: "2026-12-01T00:00:00",
      graceEndsAt: "2026-12-16T00:00:00"
    }, <LicenseNotice />);

    expect(await screen.findByText(/宽限期至 2026-12-16 00:00/)).toBeInTheDocument();
  });

  it("says when licensed features are unavailable", async () => {
    renderWithSummary({ state: "deployment_mismatch", productName: "医院管理平台" }, <LicenseNotice />);

    expect(await screen.findByText(/授权不属于本部署：已授权的功能暂不可用/)).toBeInTheDocument();
  });
});
