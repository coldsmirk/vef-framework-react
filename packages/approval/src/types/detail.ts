import type { NodeKind } from "@vef-framework-react/approval-flow-editor";

import type { AdminInstanceDetail } from "./admin";
import type { UserInfo } from "./base";
import type { ActivityAction, InstanceStatus, NodeProgressStatus, NodeVisitStatus } from "./enums";
import type { MyInstanceDetail } from "./my";

export type InstanceDetail = MyInstanceDetail | AdminInstanceDetail;

export function isMyInstanceDetail(detail: InstanceDetail): detail is MyInstanceDetail {
  return !("tenantId" in detail.instance);
}

/**
 * One assignee's involvement at an approval/handle node during a single
 * visit, mirroring the Go `approval.NodeParticipant`. `taskId` is what task
 * operations are submitted against; outcome details are fused from the action
 * log that finished the task.
 */
export interface NodeParticipant {
  taskId: string;
  user: UserInfo;
  delegator?: UserInfo;
  status: string;
  deadline?: string;
  isTimeout?: boolean;
  opinion?: string;
  attachments?: string[];
  actionTime?: string;
  transferTo?: UserInfo;
  predecessor?: UserInfo;
  handoverReason?: string;
}

/**
 * A side action recorded at a node, mirroring the Go `approval.Activity`.
 * Decisions themselves (approve / handle / reject) are not repeated here —
 * they live on the participant that made them.
 */
export interface Activity {
  action: ActivityAction;
  operator: UserInfo;
  opinion?: string;
  attachments?: string[];
  transferTo?: UserInfo;
  target?: UserInfo;
  rollbackToNodeId?: string;
  rollbackToNodeName?: string;
  addedAssignees?: UserInfo[];
  removedAssignees?: UserInfo[];
  ccUsers?: UserInfo[];
  createdAt: string;
}

/**
 * One carbon-copy recipient at a node, with the read receipt when confirmed.
 */
export interface CCRecipient {
  user: UserInfo;
  readAt?: string;
}

/**
 * Kind of an instance timeline entry: node entries plus the withdraw /
 * terminate milestones. `condition` never appears — a branch routes without
 * anything to narrate — but `end` does: reaching the end node is the only
 * signal that an instance finished by passing, since approval writes no
 * milestone the way withdraw and terminate do, and a rejection stops on the
 * approval node with a `rejected` visit instead of traversing to the end.
 */
export type TimelineEntryKind = "start" | "approval" | "handle" | "cc" | "end" | "withdraw" | "terminate" | "void";

/**
 * One step of the instance timeline — the chronological, node-by-node account
 * of the path an instance actually took, mirroring `approval.TimelineEntry`.
 * Entries end at the node currently in progress; unreached nodes are not
 * predicted.
 */
export interface TimelineEntry {
  visitId?: string;
  kind: TimelineEntryKind;
  nodeId?: string;
  name?: string;
  status?: NodeVisitStatus;
  executionType?: string;
  approvalMethod?: string;
  passRule?: string;
  /**
   * Percentage in `(0, 100]`, serialized as a decimal string.
   */
  passRatio?: string;
  /**
   * Approvals the `fixed_count` rule requires; present only under that rule.
   */
  passCount?: number;
  participants?: NodeParticipant[];
  ccRecipients?: CCRecipient[];
  activities?: Activity[];
  startedAt: string;
  finishedAt?: string;
}

/**
 * A React Flow–ready node of the instance flow graph. `kind` selects the node
 * renderer (React Flow's `type`); `data` carries the progress-annotated
 * payload.
 */
export interface FlowGraphNode {
  id: string;
  nodeId: string;
  kind: NodeKind;
  position: { x: number; y: number };
  data: FlowGraphNodeData;
}

/**
 * The runtime payload of a flow-graph node: display config plus progress and
 * the same participant / CC / activity shapes the timeline uses, aggregated
 * across the node's visits in traversal order.
 */
export interface FlowGraphNodeData {
  name: string;
  status: NodeProgressStatus;
  executionType?: string;
  approvalMethod?: string;
  passRule?: string;
  /**
   * Percentage in `(0, 100]`, serialized as a decimal string.
   */
  passRatio?: string;
  /**
   * Approvals the `fixed_count` rule requires; present only under that rule.
   */
  passCount?: number;
  participants?: NodeParticipant[];
  ccRecipients?: CCRecipient[];
  activities?: Activity[];
  startedAt?: string;
  finishedAt?: string;
}

/**
 * A React Flow–ready edge of the instance flow graph.
 */
export interface FlowGraphEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
}

/**
 * The read-only, progress-annotated projection of an instance's flow
 * definition, mirroring `approval.InstanceFlowGraph`.
 */
export interface InstanceFlowGraph {
  nodes: FlowGraphNode[];
  edges: FlowGraphEdge[];
}

/**
 * How far an instance has come and who decided what on the way
 * (`approval/instance.get_progress`), opinions and their attachments included.
 * Its participants may read it, and so may whoever the business kind lets see
 * the record behind the instance; anyone else is refused (40701). It carries
 * neither the form data nor an action, which `approval/my.get_instance_detail`
 * keeps for the participants.
 */
export interface InstanceProgress {
  instance: InstanceProgressInfo;
  timeline: TimelineEntry[];
  flowGraph: InstanceFlowGraph;
}

export interface InstanceProgressInfo {
  instanceId: string;
  instanceNo: string;
  title: string;
  flowName: string;
  applicant: UserInfo;
  status: InstanceStatus;
  currentNodeName?: string;
  createdAt: string;
  finishedAt?: string;
}
