import type { ApiRequest } from "@vef-framework-react/core";

import type { LicenseStatus } from "../types";

import userEvent from "@testing-library/user-event";
import { HTTP_CLIENT } from "@vef-framework-react/core";

import { createTestApiClient, render, screen, waitFor } from "../../test-utils";
import { LICENSE_PERMISSIONS } from "../permissions";
import { LicensePage } from "./license-page";

function activeStatus(): LicenseStatus {
  return {
    state: "active",
    product: "smp",
    productName: "医院管理平台",
    deploymentCode: "6f1d2c1e-8f43-4a1b-9c55-0a9f4c1d2e3f",
    license: {
      version: 1,
      id: "LIC-2026-0137",
      product: "smp",
      licensee: "某市第一人民医院",
      issuedAt: "2026-12-13T10:00:00+08:00",
      entitlements: [{ code: "scp" }, { code: "pacs" }],
      limits: { maxUsers: 800 }
    },
    importedAt: "2026-12-13T11:00:00+08:00",
    entitlements: [
      {
        code: "scp",
        name: "公文管理",
        known: true,
        state: "active"
      },
      {
        code: "pacs",
        name: "",
        known: false,
        state: "active"
      }
    ],
    restartRequired: false,
    checkedAt: "2026-12-13T12:00:00+08:00"
  };
}

function setupPage(options: { status: LicenseStatus; canImport?: boolean }) {
  const requests: ApiRequest[] = [];
  let { status } = options;
  const apiClient = createTestApiClient();

  vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
    .mockImplementation((_url, reqOptions) => {
      const req = (reqOptions as { data: ApiRequest }).data;
      requests.push(req);

      if (req.action === "import") {
        status = { ...activeStatus(), restartRequired: true };
      }

      return Promise.resolve({ data: status });
    });

  render(<LicensePage />, {
    apiClient,
    appContext: {
      hasPermission: token => token === LICENSE_PERMISSIONS.import ? options.canImport ?? true : true
    }
  });

  return { requests };
}

describe("LicensePage", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows the license, its grants and the deployment code", async () => {
    setupPage({ status: activeStatus() });

    expect(await screen.findByText("某市第一人民医院")).toBeInTheDocument();
    expect(screen.getByText("6f1d2c1e-8f43-4a1b-9c55-0a9f4c1d2e3f")).toBeInTheDocument();
    expect(screen.getByText("公文管理")).toBeInTheDocument();
    expect(screen.getByText("当前版本未包含")).toBeInTheDocument();
    expect(screen.getAllByText("永久").length).toBeGreaterThan(0);
    expect(screen.getByText("maxUsers")).toBeInTheDocument();
    expect(screen.queryByText("授权的功能范围已变化，重启服务后完全生效。")).not.toBeInTheDocument();
  });

  it("explains an unusable license and still shows the deployment code to apply with", async () => {
    setupPage({
      status: {
        state: "missing",
        reason: "no license has been imported",
        product: "smp",
        productName: "医院管理平台",
        deploymentCode: "6f1d2c1e-8f43-4a1b-9c55-0a9f4c1d2e3f",
        entitlements: [],
        restartRequired: false,
        checkedAt: "2026-12-13T12:00:00+08:00"
      }
    });

    expect(await screen.findByText(/未导入授权：已授权的功能暂不可用/)).toBeInTheDocument();
    expect(screen.getByText("no license has been imported")).toBeInTheDocument();
    expect(screen.getByText("6f1d2c1e-8f43-4a1b-9c55-0a9f4c1d2e3f")).toBeInTheDocument();
  });

  it("imports a pasted license and refreshes the status", async () => {
    const user = userEvent.setup();
    const { requests } = setupPage({ status: activeStatus() });

    await user.type(await screen.findByLabelText("授权文件内容"), "-----BEGIN VEF LICENSE-----");
    await user.click(screen.getByRole("button", { name: /导入授权/ }));

    await waitFor(() => expect(requests.some(req => req.action === "import")).toBe(true));
    expect(requests.find(req => req.action === "import")?.params).toEqual({ content: "-----BEGIN VEF LICENSE-----" });
    expect(await screen.findByText("授权的功能范围已变化，重启服务后完全生效。")).toBeInTheDocument();
  });

  it("reads the license from a chosen file", async () => {
    const user = userEvent.setup();
    setupPage({ status: activeStatus() });

    await user.upload(await screen.findByLabelText("授权文件"), new File(["-----BEGIN VEF LICENSE-----\nabc"], "license.lic"));

    await waitFor(() => expect(screen.getByLabelText("授权文件内容")).toHaveValue("-----BEGIN VEF LICENSE-----\nabc"));
  });

  it("hides the import without the import permission", async () => {
    setupPage({ status: activeStatus(), canImport: false });

    expect(await screen.findByText("某市第一人民医院")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /导入授权/ })).not.toBeInTheDocument();
  });
});
