import type { DataSourceApi } from "@vef-framework-react/form-editor";

import { HTTP_CLIENT } from "@vef-framework-react/core";

import { createTestApiClient, renderHook, waitFor } from "../../test-utils";
import { useFormApiCatalog } from "./use-form-api-catalog";

const SAMPLE_CATALOG: DataSourceApi[] = [
  {
    label: "职员列表",
    group: "主数据",
    resource: "md/staff",
    action: "find_options",
    version: "v1",
    params: [
      {
        in: "meta",
        name: "keyword",
        label: "关键字"
      }
    ]
  }
];

describe("useFormApiCatalog", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns a referentially stable empty array while loading and resolves to the catalog", async () => {
    const deferred = Promise.withResolvers<{ data: DataSourceApi[] }>();
    const apiClient = createTestApiClient();
    vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
      .mockImplementation(() => deferred.promise);

    const { rerender, result } = renderHook(() => useFormApiCatalog(), { apiClient });

    const firstLoadingRef = result.current;
    expect(firstLoadingRef).toEqual([]);

    rerender();
    expect(result.current).toBe(firstLoadingRef);

    deferred.resolve({ data: SAMPLE_CATALOG });

    await waitFor(() => {
      expect(result.current).toEqual(SAMPLE_CATALOG);
    });
  });

  it("returns the same stable empty array when the catalog request fails", async () => {
    const apiClient = createTestApiClient();
    const post = vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
      .mockRejectedValue(new Error("network down"));

    const { rerender, result } = renderHook(() => useFormApiCatalog(), { apiClient });

    const initialRef = result.current;

    await waitFor(() => {
      expect(post).toHaveBeenCalledTimes(1);
    });

    rerender();
    expect(result.current).toEqual([]);
    expect(result.current).toBe(initialRef);
  });

  it("skips fetching and returns an empty array when disabled", () => {
    const apiClient = createTestApiClient();
    const post = vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post");

    const { result } = renderHook(() => useFormApiCatalog({ enabled: false }), { apiClient });

    expect(result.current).toEqual([]);
    expect(post).not.toHaveBeenCalled();
  });
});
