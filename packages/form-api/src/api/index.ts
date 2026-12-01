import type { PaginatedQueryParams } from "@vef-framework-react/components";
import type { HttpClient, MutationFunction, PaginationResult, QueryFunction } from "@vef-framework-react/core";
import type { DataSourceApi } from "@vef-framework-react/form-editor";

import type {
  DescribeFormApiOperationParams,
  FormApiCandidate,
  FormApiCandidateSearch,
  FormApiCreateResult,
  FormApiEntry,
  FormApiOperationDescription,
  FormApiSaveParams,
  FormApiSearch,
  FormApiToggleEnabledParams
} from "../types";

import { toCrudReadMeta } from "@vef-framework-react/components";
import { API_PATH, createApiRequest, useApiClient } from "@vef-framework-react/core";
import { useMemo } from "react";

const RESOURCE = "sys/form_api";

/**
 * Fetch a paginated page of managed form API catalog entries (`sys/form_api.find_page`).
 */
export async function findFormApiPage(
  http: Readonly<HttpClient>,
  queryParams: PaginatedQueryParams<FormApiSearch>
): Promise<PaginationResult<FormApiEntry>> {
  const result = await http.post<PaginationResult<FormApiEntry>>(API_PATH, {
    data: createApiRequest(RESOURCE, "find_page", {}, toCrudReadMeta(queryParams))
  });

  return result.data;
}

/**
 * Create a new form API catalog entry (`sys/form_api.create`).
 */
export async function createFormApi(
  http: Readonly<HttpClient>,
  params: FormApiSaveParams
): Promise<FormApiCreateResult> {
  const result = await http.post<FormApiCreateResult>(API_PATH, {
    data: createApiRequest(RESOURCE, "create", params)
  });

  return result.data;
}

/**
 * Update an existing form API catalog entry (`sys/form_api.update`).
 */
export async function updateFormApi(
  http: Readonly<HttpClient>,
  params: FormApiSaveParams
): Promise<void> {
  await http.post<null>(API_PATH, {
    data: createApiRequest(RESOURCE, "update", params)
  });
}

/**
 * Toggle whether a form API catalog entry is enabled (`sys/form_api.toggle_enabled`).
 * Disabling always succeeds regardless of drift status; enabling requires the
 * referenced operation to remain catalog-eligible (RPC and read-only).
 */
export async function toggleFormApiEnabled(
  http: Readonly<HttpClient>,
  params: FormApiToggleEnabledParams
): Promise<void> {
  await http.post<null>(API_PATH, {
    data: createApiRequest(RESOURCE, "toggle_enabled", {
      id: params.id,
      isEnabled: params.isEnabled
    })
  });
}

/**
 * Delete a form API catalog entry by ID (`sys/form_api.delete`).
 */
export async function deleteFormApi(
  http: Readonly<HttpClient>,
  params: { id: string }
): Promise<void> {
  await http.post<null>(API_PATH, {
    data: createApiRequest(RESOURCE, "delete", { id: params.id })
  });
}

/**
 * Fetch paginated uncataloged read-only RPC candidates (`sys/form_api.find_candidates`).
 */
export async function findFormApiCandidates(
  http: Readonly<HttpClient>,
  search: FormApiCandidateSearch = {}
): Promise<PaginationResult<FormApiCandidate>> {
  const result = await http.post<PaginationResult<FormApiCandidate>>(API_PATH, {
    data: createApiRequest(RESOURCE, "find_candidates", {}, search)
  });

  return result.data;
}

/**
 * Fetch live permission, channel parameters, and derived record fields for one
 * registered operation (`sys/form_api.describe_operation`).
 */
export async function describeFormApiOperation(
  http: Readonly<HttpClient>,
  params: DescribeFormApiOperationParams
): Promise<FormApiOperationDescription> {
  const result = await http.post<FormApiOperationDescription>(API_PATH, {
    data: createApiRequest(RESOURCE, "describe_operation", params)
  });

  return result.data;
}

/**
 * Fetch the enabled, healthy designer catalog (`sys/form_api.find_catalog`),
 * already shaped as form-editor's `DataSourceApi[]`.
 */
export async function findFormApiCatalog(http: Readonly<HttpClient>): Promise<DataSourceApi[]> {
  const result = await http.post<DataSourceApi[]>(API_PATH, {
    data: createApiRequest(RESOURCE, "find_catalog", {})
  });

  return result.data;
}

/**
 * Typed query and mutation functions bound to the active `ApiClient` for `sys/form_api`.
 */
export interface FormApiClient {
  findPage: QueryFunction<PaginationResult<FormApiEntry>, PaginatedQueryParams<FormApiSearch>>;
  create: MutationFunction<FormApiCreateResult, FormApiSaveParams>;
  update: MutationFunction<void, FormApiSaveParams>;
  toggleEnabled: MutationFunction<void, FormApiToggleEnabledParams>;
  remove: MutationFunction<void, { id: string }>;
  findCandidates: QueryFunction<PaginationResult<FormApiCandidate>, FormApiCandidateSearch>;
  describeOperation: QueryFunction<FormApiOperationDescription, DescribeFormApiOperationParams>;
  findCatalog: QueryFunction<DataSourceApi[]>;
}

/**
 * Memoized `sys/form_api` query and mutation functions backed by the active `ApiClient`.
 */
export function useFormApi(): FormApiClient {
  const apiClient = useApiClient();

  return useMemo<FormApiClient>(() => {
    return {
      findPage: apiClient.createQueryFn<PaginationResult<FormApiEntry>, PaginatedQueryParams<FormApiSearch>>(
        "form_api_find_page",
        http => queryParams => findFormApiPage(http, queryParams)
      ),
      create: apiClient.createMutationFn<FormApiCreateResult, FormApiSaveParams>(
        "form_api_create",
        http => params => createFormApi(http, params)
      ),
      update: apiClient.createMutationFn<void, FormApiSaveParams>(
        "form_api_update",
        http => params => updateFormApi(http, params)
      ),
      toggleEnabled: apiClient.createMutationFn<void, FormApiToggleEnabledParams>(
        "form_api_toggle_enabled",
        http => params => toggleFormApiEnabled(http, params)
      ),
      remove: apiClient.createMutationFn<void, { id: string }>(
        "form_api_delete",
        http => params => deleteFormApi(http, params)
      ),
      findCandidates: apiClient.createQueryFn<PaginationResult<FormApiCandidate>, FormApiCandidateSearch>(
        "form_api_find_candidates",
        http => search => findFormApiCandidates(http, search)
      ),
      describeOperation: apiClient.createQueryFn<FormApiOperationDescription, DescribeFormApiOperationParams>(
        "form_api_describe_operation",
        http => params => describeFormApiOperation(http, params)
      ),
      findCatalog: apiClient.createQueryFn<DataSourceApi[]>(
        "form_api_find_catalog",
        http => () => findFormApiCatalog(http)
      )
    };
  }, [apiClient]);
}
