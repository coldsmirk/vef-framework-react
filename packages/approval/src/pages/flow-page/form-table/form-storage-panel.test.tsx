import type { ApiRequest } from "@vef-framework-react/core";

import type { FlowVersionSummary, FormStorage } from "../../../types";

import userEvent from "@testing-library/user-event";

import { mockApprovalApi, render, screen, waitFor } from "../../../../test-utils";
import { FormStoragePanel } from "./form-storage-panel";

const draft: FlowVersionSummary = {
  id: "v2",
  flowId: "f",
  version: 2,
  status: "draft",
  createdAt: "2026-12-10 10:00:00",
  createdBy: "u"
};
const published: FlowVersionSummary = {
  ...draft,
  id: "v1",
  version: 1,
  status: "published"
};
const built: FormStorage = {
  flowId: "f",
  tableName: "leave",
  versionId: "v1",
  isStale: false
};

interface PanelScene {
  formStorage?: FormStorage;
  versions?: FlowVersionSummary[];
  businessKind?: string;
  preview?: unknown;
}

/**
 * Renders the panel over a backend whose switch really switches, so what the
 * panel shows afterwards is what it reloaded.
 */
function renderPanel({
  formStorage,
  versions = [draft, published],
  businessKind,
  preview = { instanceCount: 3, failures: [] }
}: PanelScene) {
  const requests: ApiRequest[] = [];
  let current = formStorage;
  const apiClient = mockApprovalApi(req => {
    requests.push(req);

    switch (req.action) {
      case "find_versions": { return versions; }

      case "get_graph": { return {
        flow: {
          id: "f",
          code: "Leave-Request",
          businessKind
        },
        version: {
          formFields: [
            {
              key: "due",
              kind: "date",
              label: "截止日期"
            }
          ]
        },
        formStorage: current
      }; }

      case "preview_form_table": { return preview; }

      case "enable_form_table": {
        current = { ...built, tableName: String(req.params?.tableName) };
        return { instanceCount: 3, failures: [] };
      }

      case "disable_form_table": {
        current = undefined;
        return null;
      }

      case "rebuild_form_table": { return { instanceCount: 12, failures: [] }; }

      default: { return []; }
    }
  });

  render(
    <FormStoragePanel flowId="f" publishPermission="approval.flow.publish" />,
    { apiClient, appContext: { hasPermission: () => true } }
  );

  return { request: (action: string) => requests.filter(req => req.action === action) };
}

function button(name: string) {
  return screen.getByRole("button", { name: new RegExp(name) });
}

describe("FormStoragePanel", () => {
  afterEach(() => vi.restoreAllMocks());

  it("checks the existing instances before turning the tables on, then shows them", async () => {
    const user = userEvent.setup();
    const { request } = renderPanel({
      preview: {
        instanceCount: 3,
        failures: [
          {
            key: "due",
            count: 1,
            samples: [{ instanceNo: "NO-1", value: "soon" }]
          }
        ]
      }
    });

    expect(await screen.findByText(/独立存储表未启用/)).toBeVisible();
    await user.click(button("启用"));

    expect(await screen.findByText("启用时会把已有的 3 条审批单写入存储表。")).toBeVisible();
    expect(screen.getByText(/截止日期：1 条，例如 NO-1（"soon"）/)).toBeVisible();
    expect(request("enable_form_table")).toHaveLength(0);

    const name = screen.getByLabelText("存储表名");
    expect(name).toHaveValue("leave_request");
    expect(screen.getByText("表名最长 32 个字符，数据库允许的其余长度留给明细表的表名。")).toBeVisible();
    await user.clear(name);
    expect(screen.getByText("请填写存储表名")).toBeVisible();
    await user.type(name, "leave");

    const confirm = screen.getAllByRole("button", { name: /启\s*用/ }).at(-1)!;
    await user.click(confirm);

    await waitFor(() => expect(request("enable_form_table")[0]?.params).toEqual({ flowId: "f", tableName: "leave" }));
    expect(await screen.findByText("apv_form_leave")).toBeVisible();
    expect(screen.getByText("按 v1 的结构建出")).toBeVisible();
  });

  it("explains why the tables cannot be turned on", async () => {
    const user = userEvent.setup();
    const apiClient = mockApprovalApi(req => {
      switch (req.action) {
        case "find_versions": { return [published]; }

        case "get_graph": { return { flow: { id: "f", code: "leave" }, version: {} }; }

        case "preview_form_table": { throw new Error("表单设计不合法"); }

        default: { return []; }
      }
    });
    render(<FormStoragePanel flowId="f" publishPermission="p" />, { apiClient, appContext: { hasPermission: () => true } });

    await user.click(await screen.findByRole("button", { name: /启\s*用/ }));

    expect(await screen.findByText("表单设计不合法")).toBeVisible();
    expect(screen.getAllByRole("button", { name: /启\s*用/ }).at(-1)).toBeDisabled();
  });

  it("drops the tables only once their name is typed", async () => {
    const user = userEvent.setup();
    const { request } = renderPanel({ formStorage: built });

    await user.click(await screen.findByRole("button", { name: /停\s*用/ }));
    const confirm = await screen.findByRole("button", { name: "停用并删除" });
    expect(confirm).toBeDisabled();

    await user.type(screen.getByLabelText("确认存储表名"), "apv_form_leave");
    await user.click(confirm);

    await waitFor(() => expect(request("disable_form_table")[0]?.params).toEqual({ flowId: "f" }));
    expect(await screen.findByText(/独立存储表未启用/)).toBeVisible();
  });

  it("rebuilds the tables on confirmation", async () => {
    const user = userEvent.setup();
    const { request } = renderPanel({ formStorage: built });

    await user.click(await screen.findByRole("button", { name: /重\s*建/ }));
    expect(request("rebuild_form_table")).toHaveLength(0);
    await user.click(await screen.findByText(/^确\s*定$/));

    await waitFor(() => expect(request("rebuild_form_table")[0]?.params).toEqual({ flowId: "f" }));
    expect(await screen.findByText("存储表已重建，写入 12 条审批单")).toBeInTheDocument();
  });

  it("warns that an interrupted build left rows to write", async () => {
    renderPanel({ formStorage: { ...built, isStale: true } });

    expect(await screen.findByText(/尚未全部写入（上次操作中断）/)).toBeVisible();
  });

  it("waits for the first publish to build the tables of a new flow", async () => {
    renderPanel({ formStorage: { ...built, versionId: null }, versions: [draft] });

    expect(await screen.findByText("流程首次发布时建出")).toBeVisible();
    expect(screen.queryByRole("button", { name: /重\s*建/ })).not.toBeInTheDocument();
  });

  it("asks for a rebuild when a published flow's tables were never built", async () => {
    renderPanel({ formStorage: { ...built, versionId: null } });

    expect(await screen.findByText("尚未建出，请重建")).toBeVisible();
  });

  it("shows nothing for a business flow, whose data the business tables hold", async () => {
    const { request } = renderPanel({ businessKind: "leave" });

    await waitFor(() => expect(request("get_graph")).toHaveLength(1));
    expect(screen.queryByText(/独立存储表/)).not.toBeInTheDocument();
  });
});
