import type { WindowStatus } from "@vef-framework-react/calendar";
import type { FormSchema } from "@vef-framework-react/form-editor";

import type { AnnotationView } from "./annotation";
import type { FormData, UserInfo } from "./base";
import type { InstanceFlowGraph, TimelineEntry } from "./detail";
import type { AddAssigneeType, FieldPermission, InstanceAction, InstanceStatus, TaskStatus } from "./enums";
import type { VoidPolicy, VoidRecord, VoidRequestSummary } from "./void";

/**
 * A flow the current user is allowed to initiate, mirroring
 * `my.AvailableFlow`.
 */
export interface AvailableFlow {
  businessKind?: string;
  flowId: string;
  flowCode: string;
  flowName: string;
  flowIcon?: string;
  description?: string;
  labels?: Record<string, string>;
  categoryId: string;
  categoryName: string;
  initiationWindow?: WindowStatus | null;
}

/**
 * The pre-submission view of a flow for an applicant, mirroring
 * `my.StartForm`: identity fields plus the published version's host
 * form-designer document, returned verbatim. Loading it is gated exactly
 * like starting the instance.
 */
export interface StartForm {
  businessKind?: string;
  flowId: string;
  flowCode: string;
  flowName: string;
  flowIcon?: string;
  description?: string;
  versionId: string;
  version: number;
  formSchema?: FormSchema;
  /**
   * What the flow's start node lets the applicant do with each form field,
   * every field named: applied verbatim, as the detail's are. The server
   * enforces the same on submission.
   */
  fieldPermissions?: Record<string, FieldPermission>;
  /**
   * The snapshot the instance will record if the caller starts it now — the
   * form's `$applicant`, resolved exactly as starting resolves it.
   */
  applicant: UserInfo;
  /**
   * The host globals the flow exposes to its form, resolved for the caller —
   * the form's `$globals`. Absent when the flow exposes none.
   */
  globals?: Record<string, unknown>;
  initiationWindow?: WindowStatus | null;
}

/**
 * An approval instance submitted by the current user, mirroring
 * `my.InitiatedInstance`.
 */
export interface InitiatedInstance {
  instanceId: string;
  instanceNo: string;
  title: string;
  flowName: string;
  flowIcon?: string;
  status: InstanceStatus;
  currentNodeName?: string;
  createdAt: string;
  finishedAt?: string;
}

/**
 * A task awaiting the current user's action, mirroring `my.PendingTask`.
 */
export interface PendingTask {
  taskId: string;
  instanceId: string;
  instanceTitle: string;
  instanceNo: string;
  flowName: string;
  flowIcon?: string;
  applicant: UserInfo;
  nodeName: string;
  createdAt: string;
  deadline?: string;
  isTimeout: boolean;
  predecessor?: UserInfo;
}

/**
 * A task the current user has already processed, mirroring
 * `my.CompletedTask`.
 */
export interface CompletedTask {
  taskId: string;
  instanceId: string;
  instanceTitle: string;
  instanceNo: string;
  flowName: string;
  flowIcon?: string;
  applicant: UserInfo;
  nodeName: string;
  status: string;
  finishedAt?: string;
  predecessor?: UserInfo;
}

/**
 * A CC notification addressed to the current user, mirroring `my.CCRecord`.
 */
export interface MyCCRecord {
  ccRecordId: string;
  instanceId: string;
  instanceTitle: string;
  instanceNo: string;
  flowName: string;
  flowIcon?: string;
  applicant: UserInfo;
  nodeName?: string;
  isRead: boolean;
  createdAt: string;
}

/**
 * Counts of pending actions for the current user, mirroring
 * `my.PendingCounts`.
 */
export interface PendingCounts {
  pendingTaskCount: number;
  unreadCcCount: number;
}

/**
 * The instance's runtime state within a self-service detail view, mirroring
 * `my.InstanceInfo`. `formData` is already stripped of the fields this
 * viewer may not see. `labels` are the flow's host-owned selection metadata,
 * read from the mutable flow at query time (display identity, not a
 * version-pinned snapshot).
 */
export interface MyInstanceInfo {
  instanceId: string;
  instanceNo: string;
  title: string;
  flowId: string;
  flowCode: string;
  flowName: string;
  flowIcon?: string;
  labels?: Record<string, string>;
  applicant: UserInfo;
  status: InstanceStatus;
  currentNodeId?: string;
  currentNodeName?: string;
  businessKind?: string;
  businessRef?: string;
  voidPolicy?: VoidPolicy;
  voidFlowCode?: string | null;
  formData?: FormData;
  /**
   * The form-visible part of the instance's globals snapshot — the form's
   * `$globals`, as resolved at initiation. Absent when the flow exposes none.
   */
  globals?: Record<string, unknown>;
  createdAt: string;
  finishedAt?: string;
}

/**
 * One valid rollback destination, resolved server-side from the node's
 * rollback config and the instance's visit trail.
 */
export interface RollbackTarget {
  nodeId: string;
  name: string;
}

/**
 * One peer task eligible for removal, mirroring `my.RemovableAssignee`.
 * `status` is the peer task's status verbatim (`pending` / `waiting`).
 */
export interface RemovableAssignee {
  taskId: string;
  assignee: UserInfo;
  status: string;
}

/**
 * The viewer's pending task within a detail view, mirroring `my.ViewerTask`:
 * what `process_task` should target plus the node-level action configuration
 * — the client never re-derives engine semantics.
 */
export interface ViewerTask {
  taskId: string;
  nodeId: string;
  isOpinionRequired: boolean;
  addAssigneeTypes?: AddAssigneeType[];
  rollbackTargets?: RollbackTarget[];
  removableAssignees?: RemovableAssignee[];
}

/**
 * The self-service detail view of an approval instance, mirroring
 * `my.InstanceDetail`: runtime state, the version-pinned form document, the
 * node-by-node timeline, the progress-annotated flow graph, and the
 * viewer-specific action set. `fieldPermissions` is materialized for every
 * top-level form field — apply it verbatim, no default resolution.
 */
export interface MyInstanceDetail {
  instance: MyInstanceInfo;
  formSchema?: FormSchema;
  businessView?: unknown;
  annotations?: AnnotationView[];
  voidRecord?: VoidRecord;
  voidRequest?: VoidRequestSummary;
  timeline: TimelineEntry[];
  flowGraph: InstanceFlowGraph;
  availableActions: InstanceAction[];
  fieldPermissions?: Record<string, FieldPermission>;
  myTask?: ViewerTask;
}

/**
 * Search parameters for `approval/my.find_available_flows`.
 */
export interface AvailableFlowSearch {
  keyword?: string;
  labels?: Record<string, string>;
}

/**
 * Search parameters for `approval/my.find_initiated`.
 */
export interface InitiatedInstanceSearch {
  status?: InstanceStatus;
  keyword?: string;
}

/**
 * Search parameters shared by `approval/my.find_pending_tasks` and
 * `approval/my.find_completed_tasks`. Every filter is optional, and set
 * filters AND together.
 */
export interface MyTaskSearch {
  /**
   * Matches the instance title by substring.
   */
  keyword?: string;
  /**
   * Matches the applicant exactly — the value a user picker yields.
   */
  applicantId?: string;
  /**
   * Matches the applicant's name by substring, for free-text input.
   */
  applicantName?: string;
  flowId?: string;
}

/**
 * Search parameters for `approval/my.find_pending_tasks`. The arrival-time
 * bounds are inclusive `YYYY-MM-DD HH:mm:ss` timestamps.
 */
export interface PendingTaskSearch extends MyTaskSearch {
  isTimeout?: boolean;
  createdAtFrom?: string;
  createdAtTo?: string;
}

/**
 * Search parameters for `approval/my.find_completed_tasks`. `status` is how
 * the caller finished the task, narrowing within the completed statuses; the
 * finish-time bounds are inclusive `YYYY-MM-DD HH:mm:ss` timestamps.
 */
export interface CompletedTaskSearch extends MyTaskSearch {
  status?: TaskStatus;
  instanceStatus?: InstanceStatus;
  finishedAtFrom?: string;
  finishedAtTo?: string;
}

/**
 * Search parameters for `approval/my.find_cc_records`.
 */
export interface MyCCRecordSearch {
  isRead?: boolean;
}
