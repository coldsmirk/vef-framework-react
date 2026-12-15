import type { ApiRequest } from "@vef-framework-react/core";

import type { LicenseStatus } from "../../types";

import userEvent from "@testing-library/user-event";
import { HTTP_CLIENT } from "@vef-framework-react/core";

import { LicensePage } from ".";
import { createTestApiClient, render, screen, waitFor, within } from "../../../test-utils";
import { LICENSE_PERMISSIONS } from "../../permissions";

const DEPLOYMENT_CODE = "6f1d2c1e-8f43-4a1b-9c55-0a9f4c1d2e3f";

function perpetualStatus(): LicenseStatus {
  return {
    state: "active",
    product: "smp",
    productName: "医院管理平台",
    deploymentCode: DEPLOYMENT_CODE,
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

function termStatus(state: LicenseStatus["state"], checkedAt: string): LicenseStatus {
  const expiresAt = "2027-12-15T23:59:59+08:00";

  return {
    state,
    product: "smp",
    productName: "医院管理平台",
    deploymentCode: DEPLOYMENT_CODE,
    license: {
      version: 1,
      id: "LIC-2026-0138",
      product: "smp",
      licensee: "某市第一人民医院",
      issuedAt: "2026-12-15T10:00:00+08:00",
      expiresAt,
      entitlements: [{ code: "scp" }]
    },
    importedAt: "2026-12-15T10:30:00+08:00",
    graceEndsAt: "2027-12-30T23:59:59+08:00",
    entitlements: [
      {
        code: "scp",
        name: "公文管理",
        known: true,
        expiresAt,
        state
      }
    ],
    restartRequired: false,
    checkedAt
  };
}

function missingStatus(): LicenseStatus {
  return {
    state: "missing",
    reason: "no license has been imported",
    product: "smp",
    productName: "医院管理平台",
    deploymentCode: DEPLOYMENT_CODE,
    entitlements: [],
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
        status = { ...perpetualStatus(), restartRequired: true };
      }

      return Promise.resolve({ data: status });
    });

  render(<LicensePage />, {
    apiClient,
    appContext: {
      hasPermission: (token: string) => token === LICENSE_PERMISSIONS.import ? options.canImport ?? true : true
    }
  });

  return { requests };
}

function importRequest(requests: ApiRequest[]): ApiRequest | undefined {
  return requests.find(req => req.action === "import");
}

describe("LicensePage", () => {
  afterEach(() => vi.restoreAllMocks());

  describe("with a license in force", () => {
    it("shows the licensee, the grants and the deployment code", async () => {
      setupPage({ status: perpetualStatus() });

      expect(await screen.findByRole("heading", { name: "授权有效" })).toBeInTheDocument();
      expect(screen.getByText("某市第一人民医院")).toBeInTheDocument();
      expect(screen.getByText(DEPLOYMENT_CODE)).toBeInTheDocument();
      expect(screen.getByText("公文管理")).toBeInTheDocument();
      expect(screen.getByText("· 当前版本未包含")).toBeInTheDocument();
      expect(screen.queryByText("授权的应用范围已变化，重启服务后完全生效。")).not.toBeInTheDocument();
    });

    it("shows a perpetual license without a countdown", async () => {
      setupPage({ status: perpetualStatus() });

      expect(await screen.findByText("永久")).toBeInTheDocument();
      expect(screen.getByText("均为永久授权")).toBeInTheDocument();
      expect(screen.queryByText("距授权到期")).not.toBeInTheDocument();
    });

    it("lists the license limits among its facts", async () => {
      setupPage({ status: perpetualStatus() });

      expect(await screen.findByText("maxUsers")).toBeInTheDocument();
      expect(screen.getByText("800")).toBeInTheDocument();
    });

    it("counts the days left before a time-limited license expires", async () => {
      setupPage({ status: termStatus("active", "2026-12-15T11:00:00+08:00") });

      expect(await screen.findByText("距授权到期")).toBeInTheDocument();
      expect(screen.getByText("366")).toBeInTheDocument();
      expect(screen.getByRole("progressbar", { name: "授权期限已过去的比例" })).toBeInTheDocument();
    });

    it("leads with the renewal while the license is about to expire", async () => {
      setupPage({ status: termStatus("expiring", "2027-11-28T09:30:00+08:00") });

      expect(await screen.findByRole("heading", { name: "授权即将到期" })).toBeInTheDocument();
      expect(screen.getByText(/到期后还有 15 天宽限期/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /导入续期授权/ })).toBeInTheDocument();
    });

    it("counts down the grace period once the license has expired", async () => {
      setupPage({ status: termStatus("grace", "2027-12-21T08:40:00+08:00") });

      expect(await screen.findByRole("heading", { name: "授权已到期，处于宽限期" })).toBeInTheDocument();
      expect(screen.getByText("宽限期剩余")).toBeInTheDocument();
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    });

    it("says when a restart is needed for the licensed set to take effect", async () => {
      setupPage({ status: { ...perpetualStatus(), restartRequired: true } });

      expect(await screen.findByText("授权的应用范围已变化，重启服务后完全生效。")).toBeInTheDocument();
    });

    it("imports a renewal through the dialog", async () => {
      const user = userEvent.setup();
      const { requests } = setupPage({ status: perpetualStatus() });

      await user.click(await screen.findByRole("button", { name: /导入授权/ }));
      const dialog = await screen.findByRole("dialog");
      await user.click(within(dialog).getByRole("button", { name: /改为粘贴授权内容/ }));
      await user.type(within(dialog).getByLabelText("授权文件内容"), "-----BEGIN VEF LICENSE-----");
      await user.click(within(dialog).getByRole("button", { name: /导入授权/ }));

      await waitFor(() => expect(importRequest(requests)?.params).toEqual({ content: "-----BEGIN VEF LICENSE-----" }));
      expect(await screen.findByText("授权的应用范围已变化，重启服务后完全生效。")).toBeInTheDocument();
    });

    it("hides the import without the import permission", async () => {
      setupPage({ status: perpetualStatus(), canImport: false });

      expect(await screen.findByText("某市第一人民医院")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /导入授权/ })).not.toBeInTheDocument();
    });
  });

  describe("with a license that no longer works", () => {
    it("offers the import beside the lapsed license", async () => {
      setupPage({ status: termStatus("expired", "2028-01-04T10:05:00+08:00") });

      expect(await screen.findByRole("heading", { name: "授权已到期" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "导入新授权" })).toBeInTheDocument();
      expect(screen.getByLabelText("授权文件")).toBeInTheDocument();
      expect(screen.getByText("已停用")).toBeInTheDocument();
    });

    it("explains a license bound to another deployment", async () => {
      setupPage({
        status: {
          ...termStatus("deployment_mismatch", "2026-12-15T11:00:00+08:00"),
          reason: "bound to deployment 1111, this is 2222"
        }
      });

      expect(await screen.findByRole("heading", { name: "授权不属于本部署" })).toBeInTheDocument();
      expect(screen.getByText(/请用本部署的部署码重新申请授权/)).toBeInTheDocument();
      expect(screen.getByText("bound to deployment 1111, this is 2222")).toBeInTheDocument();
    });
  });

  describe("without a license", () => {
    it("leads to the deployment code and the import", async () => {
      setupPage({ status: missingStatus() });

      expect(await screen.findByRole("heading", { name: "系统尚未授权" })).toBeInTheDocument();
      expect(screen.getByText(DEPLOYMENT_CODE)).toBeInTheDocument();
      expect(screen.getByText("发给厂商申请授权")).toBeInTheDocument();
      expect(screen.getByLabelText("授权文件")).toBeInTheDocument();
      expect(screen.queryByText("no license has been imported")).not.toBeInTheDocument();
    });

    it("sends those who cannot import to an administrator", async () => {
      setupPage({ status: missingStatus(), canImport: false });

      expect(await screen.findByText(/请将部署码提供给系统管理员/)).toBeInTheDocument();
      expect(screen.queryByLabelText("授权文件")).not.toBeInTheDocument();
    });

    it("imports a chosen license file", async () => {
      const user = userEvent.setup();
      const { requests } = setupPage({ status: missingStatus() });

      await user.upload(await screen.findByLabelText("授权文件"), new File(["-----BEGIN VEF LICENSE-----\nabc"], "license.lic"));
      expect(await screen.findByText("license.lic")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /导入授权/ }));

      await waitFor(() => expect(importRequest(requests)?.params).toEqual({ content: "-----BEGIN VEF LICENSE-----\nabc" }));
      expect(await screen.findByRole("heading", { name: "授权有效" })).toBeInTheDocument();
    });

    it("keeps the import disabled until there is something to import", async () => {
      const user = userEvent.setup();
      setupPage({ status: missingStatus() });

      await user.click(await screen.findByRole("button", { name: /改为粘贴授权内容/ }));
      await user.type(screen.getByLabelText("授权文件内容"), " ".repeat(3));

      expect(screen.getByRole("button", { name: /导入授权/ })).toBeDisabled();
    });
  });

  describe("copying the deployment code", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      Reflect.deleteProperty(document, "execCommand");
    });

    it("writes it to the clipboard in a secure context", async () => {
      const user = userEvent.setup();
      vi.stubGlobal("isSecureContext", true);
      setupPage({ status: missingStatus() });

      await user.click(await screen.findByRole("button", { name: /复制/ }));

      await waitFor(async () => expect(await navigator.clipboard.readText()).toBe(DEPLOYMENT_CODE));
      expect(await screen.findByText("已复制部署码")).toBeInTheDocument();
    });

    it("falls back to the copy command over plain HTTP", async () => {
      const user = userEvent.setup();
      const execCommand = vi.fn<(command: string) => boolean>(() => true);
      vi.stubGlobal("isSecureContext", false);
      Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
      setupPage({ status: missingStatus() });

      await user.click(await screen.findByRole("button", { name: /复制/ }));

      expect(execCommand).toHaveBeenCalledWith("copy");
      expect(await screen.findByText("已复制部署码")).toBeInTheDocument();
    });

    it("says so when the copy is refused", async () => {
      const user = userEvent.setup();
      vi.stubGlobal("isSecureContext", false);
      Object.defineProperty(document, "execCommand", { configurable: true, value: () => false });
      setupPage({ status: missingStatus() });

      await user.click(await screen.findByRole("button", { name: /复制/ }));

      expect(await screen.findByText("复制失败，请手动选中部署码复制")).toBeInTheDocument();
    });
  });
});
