import type { PaginatedQueryParams } from "@vef-framework-react/components";
import type { HttpClient, MutationFunction, PaginationResult, QueryFunction } from "@vef-framework-react/core";

import type {
  BusinessKindDescriptor,
  CreateFlowParams,
  DeployFlowParams,
  EnableFormTableParams,
  Flow,
  FlowGraphBundle,
  FlowInitiator,
  FlowSearch,
  FlowVersion,
  FlowVersionSummary,
  FormMigrationPreview,
  FormTableParams,
  FormTableReport,
  KindOptions,
  PreviewFormMigrationParams,
  PublishVersionParams,
  ToggleFlowActiveParams,
  UpdateFlowParams
} from "../types";

import { API_PATH, createApiRequest, useApiClient } from "@vef-framework-react/core";
import { useMemo } from "react";

import { toApprovalPagedParams } from "./query";

const RESOURCE = "approval/flow";

/**
 * The time the backend allows the operations that convert every instance of
 * a flow into its storage tables (`formTableTimeout`): publishing, building
 * the tables, and previewing either.
 */
const FORM_TABLE_TIMEOUT_MS = 10 * 60_000;

export async function fetchFlows(post: HttpClient["post"], params: PaginatedQueryParams<FlowSearch>) {
  const result = await post<PaginationResult<Flow>>(API_PATH, { data: createApiRequest(RESOURCE, "find_flows", toApprovalPagedParams(params)) });
  return result.data;
}

/**
 * The management API of flow definitions: the paginated list plus the
 * definition lifecycle (create → deploy → publish) and its auxiliary queries.
 * Mutations return the created/updated records so callers can chain the
 * lifecycle (e.g. create → deploy with the returned flow id).
 */
export interface FlowApi {
  findFlows: QueryFunction<PaginationResult<Flow>, PaginatedQueryParams<FlowSearch>>;
  create: MutationFunction<Flow, CreateFlowParams>;
  update: MutationFunction<Flow, UpdateFlowParams>;
  deploy: MutationFunction<FlowVersion, DeployFlowParams>;
  publishVersion: MutationFunction<unknown, PublishVersionParams>;
  /**
   * What deploying a design would do to the flow's storage tables:
   * the changes against the published version and the existing values the
   * rules fail to convert. Writes nothing; a mutation because the designer
   * runs it on demand while saving.
   */
  previewFormMigration: MutationFunction<FormMigrationPreview, PreviewFormMigrationParams>;
  /**
   * What `enableFormTable` would write, without writing it.
   */
  previewFormTable: QueryFunction<FormTableReport, FormTableParams>;
  /**
   * Gives a flow storage tables and builds them from every instance.
   */
  enableFormTable: MutationFunction<FormTableReport, EnableFormTableParams>;
  /**
   * Drops the flow's storage tables; the instances keep their form data.
   */
  disableFormTable: MutationFunction<unknown, FormTableParams>;
  /**
   * Drops the flow's storage tables and builds them again from every
   * instance.
   */
  rebuildFormTable: MutationFunction<FormTableReport, FormTableParams>;
  toggleActive: MutationFunction<unknown, ToggleFlowActiveParams>;
  getGraph: QueryFunction<FlowGraphBundle, { flowId: string; versionId?: string }>;
  findVersions: QueryFunction<FlowVersionSummary[], { flowId: string }>;
  findInitiators: QueryFunction<FlowInitiator[], { flowId: string }>;
  /**
   * The application's assignee / CC / initiator vocabularies. Application-wide
   * rather than per-flow: every flow is designed against the same registered
   * resolvers.
   */
  listKindOptions: QueryFunction<KindOptions, Record<string, never>>;
  listBusinessKinds: QueryFunction<BusinessKindDescriptor[], Record<string, never>>;
}

/**
 * Management API for flow definitions.
 */
export function useFlowApi(): FlowApi {
  const apiClient = useApiClient();

  return useMemo<FlowApi>(
    () => {
      return {
        findFlows: apiClient.createQueryFn<PaginationResult<Flow>, PaginatedQueryParams<FlowSearch>>(
          "approval_flow_find_flows",
          ({ post }) => params => fetchFlows(post, params)
        ),
        create: apiClient.createMutationFn<Flow, CreateFlowParams>(
          "approval_flow_create",
          ({ post }) => async params => {
            const result = await post<Flow>(API_PATH, { data: createApiRequest(RESOURCE, "create", params) });

            return result.data;
          }
        ),
        update: apiClient.createMutationFn<Flow, UpdateFlowParams>(
          "approval_flow_update",
          ({ post }) => async params => {
            const result = await post<Flow>(API_PATH, { data: createApiRequest(RESOURCE, "update", params) });

            return result.data;
          }
        ),
        deploy: apiClient.createMutationFn<FlowVersion, DeployFlowParams>(
          "approval_flow_deploy",
          ({ post }) => async params => {
            const result = await post<FlowVersion>(API_PATH, { data: createApiRequest(RESOURCE, "deploy", params) });

            return result.data;
          }
        ),
        publishVersion: apiClient.createMutationFn<unknown, PublishVersionParams>(
          "approval_flow_publish_version",
          ({ post }) => params => post(API_PATH, { data: createApiRequest(RESOURCE, "publish_version", params), timeout: FORM_TABLE_TIMEOUT_MS })
        ),
        previewFormMigration: apiClient.createMutationFn<FormMigrationPreview, PreviewFormMigrationParams>(
          "approval_flow_preview_form_migration",
          ({ post }) => async params => {
            const result = await post<FormMigrationPreview>(API_PATH, {
              data: createApiRequest(RESOURCE, "preview_form_migration", params),
              timeout: FORM_TABLE_TIMEOUT_MS
            });

            return result.data;
          }
        ),
        previewFormTable: apiClient.createQueryFn<FormTableReport, FormTableParams>(
          "approval_flow_preview_form_table",
          ({ post }) => async params => {
            const result = await post<FormTableReport>(API_PATH, {
              data: createApiRequest(RESOURCE, "preview_form_table", params),
              timeout: FORM_TABLE_TIMEOUT_MS
            });

            return result.data;
          }
        ),
        enableFormTable: apiClient.createMutationFn<FormTableReport, EnableFormTableParams>(
          "approval_flow_enable_form_table",
          ({ post }) => async params => {
            const result = await post<FormTableReport>(API_PATH, {
              data: createApiRequest(RESOURCE, "enable_form_table", params),
              timeout: FORM_TABLE_TIMEOUT_MS
            });

            return result.data;
          }
        ),
        disableFormTable: apiClient.createMutationFn<unknown, FormTableParams>(
          "approval_flow_disable_form_table",
          ({ post }) => params => post(API_PATH, { data: createApiRequest(RESOURCE, "disable_form_table", params) })
        ),
        rebuildFormTable: apiClient.createMutationFn<FormTableReport, FormTableParams>(
          "approval_flow_rebuild_form_table",
          ({ post }) => async params => {
            const result = await post<FormTableReport>(API_PATH, {
              data: createApiRequest(RESOURCE, "rebuild_form_table", params),
              timeout: FORM_TABLE_TIMEOUT_MS
            });

            return result.data;
          }
        ),
        toggleActive: apiClient.createMutationFn<unknown, ToggleFlowActiveParams>(
          "approval_flow_toggle_active",
          ({ post }) => params => post(API_PATH, { data: createApiRequest(RESOURCE, "toggle_active", params) })
        ),
        getGraph: apiClient.createQueryFn<FlowGraphBundle, { flowId: string; versionId?: string }>(
          "approval_flow_get_graph",
          ({ post }) => async params => {
            const result = await post<FlowGraphBundle>(API_PATH, { data: createApiRequest(RESOURCE, "get_graph", params) });

            return result.data;
          }
        ),
        findVersions: apiClient.createQueryFn<FlowVersionSummary[], { flowId: string }>(
          "approval_flow_find_versions",
          ({ post }) => async params => {
            const result = await post<FlowVersionSummary[]>(API_PATH, { data: createApiRequest(RESOURCE, "find_versions", params) });

            return result.data;
          }
        ),
        findInitiators: apiClient.createQueryFn<FlowInitiator[], { flowId: string }>(
          "approval_flow_find_initiators",
          ({ post }) => async params => {
            const result = await post<FlowInitiator[]>(API_PATH, { data: createApiRequest(RESOURCE, "find_initiators", params) });

            return result.data;
          }
        ),
        listBusinessKinds: apiClient.createQueryFn<BusinessKindDescriptor[], Record<string, never>>(
          "approval_flow_list_business_kinds",
          ({ post }) => async () => {
            const result = await post<BusinessKindDescriptor[]>(API_PATH, { data: createApiRequest(RESOURCE, "list_business_kinds", {}) });

            return result.data;
          }
        ),
        listKindOptions: apiClient.createQueryFn<KindOptions, Record<string, never>>(
          "approval_flow_list_kind_options",
          ({ post }) => async () => {
            const result = await post<KindOptions>(API_PATH, { data: createApiRequest(RESOURCE, "list_kind_options", {}) });

            return result.data;
          }
        )
      };
    },
    [apiClient]
  );
}
