import type { PaginatedQueryParams } from "@vef-framework-react/components";
import type { ApiResult, MutationFunction, PaginationResult, QueryFunction } from "@vef-framework-react/core";

import type { Delegation, DelegationParams, DelegationSearch } from "../types";

import { toCrudReadMeta } from "@vef-framework-react/components";
import { API_PATH, createApiRequest, useApiClient } from "@vef-framework-react/core";
import { useMemo } from "react";

const RESOURCE = "approval/delegation";

/**
 * The CRUD API of approval delegations, shaped to plug straight into
 * `CrudPage`. The list is served by the framework's standard `find_page`,
 * which reads its filters and pagination from the request meta.
 */
export interface DelegationApi {
  findPage: QueryFunction<PaginationResult<Delegation>, PaginatedQueryParams<DelegationSearch>>;
  create: MutationFunction<ApiResult<unknown>, DelegationParams>;
  update: MutationFunction<ApiResult<unknown>, DelegationParams>;
  remove: MutationFunction<ApiResult<unknown>, Delegation>;
}

/**
 * CRUD API for approval delegations.
 */
export function useDelegationApi(): DelegationApi {
  const apiClient = useApiClient();

  return useMemo<DelegationApi>(
    () => {
      return {
        findPage: apiClient.createQueryFn<PaginationResult<Delegation>, PaginatedQueryParams<DelegationSearch>>(
          "approval_delegation_find_page",
          ({ post }) => async queryParams => {
            const result = await post<PaginationResult<Delegation>>(API_PATH, {
              data: createApiRequest(RESOURCE, "find_page", {}, toCrudReadMeta(queryParams))
            });

            return result.data;
          }
        ),
        create: apiClient.createMutationFn<ApiResult<unknown>, DelegationParams>(
          "approval_delegation_create",
          ({ post }) => params => post(API_PATH, { data: createApiRequest(RESOURCE, "create", params) })
        ),
        update: apiClient.createMutationFn<ApiResult<unknown>, DelegationParams>(
          "approval_delegation_update",
          ({ post }) => params => post(API_PATH, { data: createApiRequest(RESOURCE, "update", params) })
        ),
        remove: apiClient.createMutationFn<ApiResult<unknown>, Delegation>(
          "approval_delegation_delete",
          ({ post }) => row => post(API_PATH, { data: createApiRequest(RESOURCE, "delete", { id: row.id }) })
        )
      };
    },
    [apiClient]
  );
}
