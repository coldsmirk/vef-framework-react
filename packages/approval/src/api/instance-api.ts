import type { MutationFunction, QueryFunction } from "@vef-framework-react/core";

import type {
  AddAssigneeParams,
  AddCCParams,
  AnnotationView,
  InstanceProgress,
  MarkCCReadParams,
  ProcessTaskParams,
  RemoveAssigneeParams,
  ResubmitInstanceParams,
  SaveAnnotationParams,
  StartInstanceParams,
  UrgeTaskParams,
  WithdrawInstanceParams
} from "../types";

import { API_PATH, createApiRequest, useApiClient } from "@vef-framework-react/core";
import { useMemo } from "react";

const RESOURCE = "approval/instance";

/**
 * The runtime actions of the approval engine: submission, the per-task
 * decision, and the participant side actions — each a mutation triggered
 * imperatively from the detail views — and the progress of an instance.
 */
export interface InstanceApi {
  /**
   * For a business page showing where a record's approval stands to people who
   * may not take part in it.
   */
  getProgress: QueryFunction<InstanceProgress, { instanceId: string }>;
  saveAnnotation: MutationFunction<AnnotationView, SaveAnnotationParams>;
  deleteAnnotation: MutationFunction<unknown, { id: string }>;
  start: MutationFunction<unknown, StartInstanceParams>;
  processTask: MutationFunction<unknown, ProcessTaskParams>;
  withdraw: MutationFunction<unknown, WithdrawInstanceParams>;
  resubmit: MutationFunction<unknown, ResubmitInstanceParams>;
  addCC: MutationFunction<unknown, AddCCParams>;
  markCCRead: MutationFunction<unknown, MarkCCReadParams>;
  addAssignee: MutationFunction<unknown, AddAssigneeParams>;
  removeAssignee: MutationFunction<unknown, RemoveAssigneeParams>;
  urgeTask: MutationFunction<unknown, UrgeTaskParams>;
}

/**
 * Runtime action API for approval instances and tasks.
 */
export function useInstanceApi(): InstanceApi {
  const apiClient = useApiClient();

  return useMemo<InstanceApi>(
    () => {
      function action<TParams extends object>(name: string): MutationFunction<unknown, TParams> {
        return apiClient.createMutationFn<unknown, TParams>(
          `approval_instance_${name}`,
          ({ post }) => params => post(API_PATH, { data: createApiRequest(RESOURCE, name, params) })
        );
      }

      return {
        getProgress: apiClient.createQueryFn<InstanceProgress, { instanceId: string }>(
          "approval_instance_get_progress",
          ({ post }) => async params => {
            const result = await post<InstanceProgress>(API_PATH, { data: createApiRequest(RESOURCE, "get_progress", params) });

            return result.data;
          }
        ),
        saveAnnotation: apiClient.createMutationFn<AnnotationView, SaveAnnotationParams>(
          "approval_instance_save_annotation",
          ({ post }) => async params => {
            const result = await post<AnnotationView>(API_PATH, { data: createApiRequest(RESOURCE, "save_annotation", params) });

            return result.data;
          }
        ),
        deleteAnnotation: action<{ id: string }>("delete_annotation"),
        start: action<StartInstanceParams>("start"),
        processTask: action<ProcessTaskParams>("process_task"),
        withdraw: action<WithdrawInstanceParams>("withdraw"),
        resubmit: action<ResubmitInstanceParams>("resubmit"),
        addCC: action<AddCCParams>("add_cc"),
        markCCRead: action<MarkCCReadParams>("mark_cc_read"),
        addAssignee: action<AddAssigneeParams>("add_assignee"),
        removeAssignee: action<RemoveAssigneeParams>("remove_assignee"),
        urgeTask: action<UrgeTaskParams>("urge_task")
      };
    },
    [apiClient]
  );
}
