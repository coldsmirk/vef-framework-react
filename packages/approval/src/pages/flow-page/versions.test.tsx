import type { ApiRequest } from "@vef-framework-react/core";

import type { Flow } from "../../types";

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
  currentVersion: 1
};

describe("FlowVersionsDrawer", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows the flow's storage tables above its versions and publishes a draft on confirmation", async () => {
    const user = userEvent.setup();
    const requests: ApiRequest[] = [];
    const apiClient = mockApprovalApi(req => {
      requests.push(req);

      switch (req.action) {
        case "find_versions": { return [
          {
            id: "v2",
            flowId: "f",
            version: 2,
            status: "draft",
            createdAt: "2026-12-10 10:00:00",
            createdBy: "u"
          },
          {
            id: "v1",
            flowId: "f",
            version: 1,
            status: "published",
            createdAt: "2026-12-01 10:00:00",
            createdBy: "u"
          }
        ]; }

        case "get_graph": { return {
          flow,
          version: {},
          formStorage: {
            flowId: "f",
            tableName: "leave",
            versionId: "v1",
            isStale: false
          }
        }; }

        default: { return []; }
      }
    });

    render(
      <FlowVersionsDrawer open flow={flow} publishPermission="approval.flow.publish" onClose={vi.fn()} />,
      { apiClient, appContext: { hasPermission: () => true } }
    );

    expect(await screen.findByText("按 v1 的结构建出")).toBeVisible();

    await user.click(screen.getByText(/^发\s*布$/));
    await user.click(await screen.findByText(/^确\s*定$/));

    await waitFor(() => expect(requests.find(req => req.action === "publish_version")?.params).toEqual({ versionId: "v2" }));
    expect(await screen.findByText("版本已发布")).toBeInTheDocument();
  });
});
