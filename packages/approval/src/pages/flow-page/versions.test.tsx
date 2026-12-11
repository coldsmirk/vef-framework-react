import type { ApiRequest } from "@vef-framework-react/core";

import type { Flow, FlowVersionSummary, FormStorage, StorageMode } from "../../types";

import userEvent from "@testing-library/user-event";

import { mockApprovalApi, render, screen, waitFor } from "../../../test-utils";
import { FlowVersionsDrawer } from "./versions";

const flow: Flow = {
  id: "f",
  tenantId: "t",
  isShared: false,
  code: "leave",
  name: "请假",
  categoryId: "c",
  adminUserIds: [],
  isAllInitiationAllowed: true,
  instanceTitleTemplate: "请假申请",
  isActive: true,
  currentVersion: 2
};

function versions(publishedMode: StorageMode): FlowVersionSummary[] {
  return [
    {
      id: "v2",
      flowId: "f",
      version: 2,
      status: "draft",
      storageMode: "table",
      createdAt: "2026-12-10 10:00:00",
      createdBy: "u"
    },
    {
      id: "v1",
      flowId: "f",
      version: 1,
      status: "published",
      storageMode: publishedMode,
      createdAt: "2026-12-01 10:00:00",
      createdBy: "u"
    }
  ];
}

function renderDrawer(formStorage: FormStorage | undefined, publishedMode: StorageMode = "table") {
  const rebuilds: ApiRequest[] = [];
  const graphs: ApiRequest[] = [];
  const apiClient = mockApprovalApi(req => {
    switch (req.action) {
      case "find_versions": { return versions(publishedMode); }

      case "get_graph": {
        graphs.push(req);
        return { version: { storageMode: "table" }, formStorage };
      }

      case "rebuild_form_table": {
        rebuilds.push(req);
        return { instanceCount: 12, failures: [] };
      }

      default: { return []; }
    }
  });

  render(
    <FlowVersionsDrawer open flow={flow} publishPermission="approval.flow.publish" onClose={vi.fn()} />,
    { apiClient, appContext: { hasPermission: () => true } }
  );

  return { rebuilds, graphs };
}

describe("flow storage tables", () => {
  afterEach(() => vi.restoreAllMocks());

  it("names the tables and the version they mirror, and rebuilds them on confirmation", async () => {
    const user = userEvent.setup();
    const { rebuilds } = renderDrawer({
      flowId: "f",
      tableName: "leave",
      versionId: "v1",
      isStale: false
    });

    expect(await screen.findByText("apv_form_leave")).toBeVisible();
    expect(screen.getByText("按 v1 的结构建出")).toBeVisible();
    expect(screen.queryByText(/尚未全部重新写入/)).not.toBeInTheDocument();

    await user.click(screen.getByText("重建存储表"));
    expect(rebuilds).toHaveLength(0);
    await user.click(await screen.findByText(/^确\s*定$/));

    await waitFor(() => expect(rebuilds).toHaveLength(1));
    expect(rebuilds[0]?.params).toEqual({ flowId: "f" });
    expect(await screen.findByText("存储表已重建，写入 12 条审批单")).toBeInTheDocument();
  });

  it("warns that a stopped publish left rows to rewrite", async () => {
    renderDrawer({
      flowId: "f",
      tableName: "leave",
      versionId: "v1",
      isStale: true
    });

    expect(await screen.findByText(/尚未全部重新写入（上次发布中断）/)).toBeVisible();
  });

  it("offers no rebuild before a table-storage version is published", async () => {
    renderDrawer({
      flowId: "f",
      tableName: "leave",
      isStale: false
    }, "json");

    expect(await screen.findByText("尚未建出，发布独立表存储的版本时建出")).toBeVisible();
    expect(screen.queryByText("重建存储表")).not.toBeInTheDocument();
  });

  it("builds the missing tables of a published table-storage version", async () => {
    const user = userEvent.setup();
    const { rebuilds } = renderDrawer({
      flowId: "f",
      tableName: "leave",
      isStale: false
    });

    expect(await screen.findByText("尚未建出，可按当前发布的 v1 重建")).toBeVisible();

    await user.click(screen.getByText("重建存储表"));
    await user.click(await screen.findByText(/^确\s*定$/));

    await waitFor(() => expect(rebuilds).toHaveLength(1));
  });

  it("asks for a table name when a table-storage version was published without one", async () => {
    renderDrawer(undefined);

    expect(await screen.findByText(/当前发布的 v1 使用独立表存储，但流程尚未填写存储表名/)).toBeVisible();
    expect(screen.queryByText("重建存储表")).not.toBeInTheDocument();
  });

  it("shows nothing of storage for a JSON flow without a table name", async () => {
    const { graphs } = renderDrawer(undefined, "json");

    expect(await screen.findByText("v2")).toBeVisible();
    await waitFor(() => expect(graphs).toEqual([expect.objectContaining({ params: { flowId: "f", versionId: "v2" } })]));
    expect(screen.queryByText("存储表")).not.toBeInTheDocument();
  });
});
