import type { PaginatedQueryParams } from "@vef-framework-react/components";
import type { ApiRequest } from "@vef-framework-react/core";

import type { FormApiSearch } from "../types";

import { SYMBOL_PAGINATION } from "@vef-framework-react/components";
import { HTTP_CLIENT } from "@vef-framework-react/core";

import { createTestApiClient } from "../../test-utils";
import {
  createFormApi,
  deleteFormApi,
  describeFormApiOperation,
  findFormApiCandidates,
  findFormApiCatalog,
  findFormApiPage,
  toggleFormApiEnabled,
  updateFormApi
} from "./index";

describe("sys/form_api API functions", () => {
  afterEach(() => vi.restoreAllMocks());

  it("folds find_page filters and pagination into request meta", async () => {
    const apiClient = createTestApiClient();
    const post = vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
      .mockResolvedValue({
        data: {
          total: 0,
          page: 2,
          size: 10,
          items: []
        }
      });

    const queryParams = {
      keyword: "staff",
      groupName: "HR",
      isEnabled: true,
      [SYMBOL_PAGINATION]: { page: 2, size: 10 }
    } as PaginatedQueryParams<FormApiSearch>;

    await findFormApiPage(apiClient[HTTP_CLIENT], queryParams);

    expect(post).toHaveBeenCalledWith("/api", {
      data: expect.objectContaining({
        resource: "sys/form_api",
        action: "find_page",
        params: {},
        meta: {
          keyword: "staff",
          groupName: "HR",
          isEnabled: true,
          page: 2,
          size: 10
        }
      })
    });
  });

  it("sends candidate search and pagination in request meta", async () => {
    const apiClient = createTestApiClient();
    const post = vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
      .mockResolvedValue({
        data: {
          total: 0,
          page: 1,
          size: 15,
          items: []
        }
      });

    await findFormApiCandidates(apiClient[HTTP_CLIENT], {
      keyword: "md/",
      page: 1,
      size: 15
    });

    expect(post).toHaveBeenCalledWith("/api", {
      data: expect.objectContaining({
        resource: "sys/form_api",
        action: "find_candidates",
        params: {},
        meta: {
          keyword: "md/",
          page: 1,
          size: 15
        }
      })
    });
  });

  it("sends operation identifier in params for describe_operation", async () => {
    const apiClient = createTestApiClient();
    const post = vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
      .mockResolvedValue({
        data: {
          resource: "md/staff",
          action: "find_page",
          version: "v1"
        }
      });

    await describeFormApiOperation(apiClient[HTTP_CLIENT], {
      resource: "md/staff",
      action: "find_page",
      version: "v1"
    });

    expect(post).toHaveBeenCalledWith("/api", {
      data: expect.objectContaining({
        resource: "sys/form_api",
        action: "describe_operation",
        params: {
          resource: "md/staff",
          action: "find_page",
          version: "v1"
        }
      })
    });
  });

  it("sends create, update, toggle_enabled, delete, and find_catalog RPC envelopes", async () => {
    const apiClient = createTestApiClient();
    const requests: ApiRequest[] = [];
    vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
      .mockImplementation((_url, options) => {
        requests.push((options as { data: ApiRequest }).data);
        return Promise.resolve({ data: [] });
      });

    await createFormApi(apiClient[HTTP_CLIENT], {
      resource: "md/staff",
      action: "find_options",
      label: "Staff Options",
      sortOrder: 10
    });
    await updateFormApi(apiClient[HTTP_CLIENT], {
      id: "entry-1",
      resource: "md/staff",
      action: "find_options",
      label: "Staff Options",
      sortOrder: 20,
      isEnabled: false
    });
    await toggleFormApiEnabled(apiClient[HTTP_CLIENT], {
      id: "entry-1",
      isEnabled: false
    });
    await deleteFormApi(apiClient[HTTP_CLIENT], { id: "entry-1" });
    await findFormApiCatalog(apiClient[HTTP_CLIENT]);

    expect(requests.map(req => `${req.resource}.${req.action}`)).toEqual([
      "sys/form_api.create",
      "sys/form_api.update",
      "sys/form_api.toggle_enabled",
      "sys/form_api.delete",
      "sys/form_api.find_catalog"
    ]);
    expect(requests[2]?.params).toEqual({
      id: "entry-1",
      isEnabled: false
    });
  });
});
