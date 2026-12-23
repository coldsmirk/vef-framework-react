import type { ApiRequest } from "@vef-framework-react/core";

import { mockApprovalApi, renderHook } from "../../test-utils";
import { useInstanceApi } from "./instance-api";

describe("getProgress", () => {
  afterEach(() => vi.restoreAllMocks());

  it("asks the instance resource for one instance and returns its progress", async () => {
    const progress = {
      instance: { instanceId: "i" },
      timeline: [],
      flowGraph: { nodes: [], edges: [] }
    };
    const requests: ApiRequest[] = [];
    const apiClient = mockApprovalApi(request => {
      requests.push(request);

      return progress;
    });
    const { result } = renderHook(() => useInstanceApi(), { apiClient });

    await expect(apiClient.fetchQuery({
      queryKey: [result.current.getProgress.key, { instanceId: "i" }],
      queryFn: result.current.getProgress
    })).resolves.toEqual(progress);
    expect(requests).toEqual([
      expect.objectContaining({
        resource: "approval/instance",
        action: "get_progress",
        params: { instanceId: "i" }
      })
    ]);
  });
});
