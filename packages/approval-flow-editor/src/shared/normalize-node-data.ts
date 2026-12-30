import type {
  ApprovalNodeData,
  CcNodeData,
  GroupQuorum,
  HandleNodeData,
  NodeDataMap,
  NodeKind,
  StartNodeData,
  TaskNodeData
} from "../types";

/**
 * Designer defaults approval and handle nodes have in common.
 * Mirrors the backend's `approval.Default*` constants (node_data.go) — the
 * two lists must stay in lockstep so "what the designer shows" and "what the
 * engine runs" are identical by construction.
 */
export const TASK_NODE_DEFAULTS = {
  executionType: "manual",
  isTransferAllowed: true,
  isOpinionRequired: false,
  timeoutHours: 0,
  timeoutAction: "none",
  timeoutNotifyBeforeHours: 0,
  urgeCooldownMinutes: 0
} as const satisfies Partial<TaskNodeData>;

/**
 * Designer defaults specific to approval nodes.
 */
export const APPROVAL_NODE_DEFAULTS = {
  ...TASK_NODE_DEFAULTS,
  emptyAssigneeAction: "auto_reject",
  approvalMethod: "parallel",
  passRule: "all",
  // Stored as a percentage in (0, 100] — the single convention shared with
  // the backend engine, which consumes the value verbatim.
  passRatio: 100,
  passCount: 1,
  rejectRule: "unreachable",
  sameApplicantAction: "self_approve",
  consecutiveApproverAction: "none",
  rollbackType: "previous",
  rollbackDataStrategy: "keep",
  isRollbackAllowed: true,
  isAddAssigneeAllowed: true,
  addAssigneeTypes: ["before", "after", "parallel"],
  isRemoveAssigneeAllowed: true,
  isManualCcAllowed: true
} as const satisfies Partial<ApprovalNodeData>;

/**
 * Defaults of a configured group quorum. A node without one requires none.
 */
export const GROUP_QUORUM_DEFAULTS = {
  minPerGroup: 1
} as const satisfies Partial<GroupQuorum>;

/**
 * Designer defaults specific to handle nodes. They cannot reject, so one that
 * resolves nobody passes by default.
 */
export const HANDLE_NODE_DEFAULTS = {
  ...TASK_NODE_DEFAULTS,
  emptyAssigneeAction: "auto_pass"
} as const satisfies Partial<HandleNodeData>;

/**
 * Designer defaults specific to CC nodes.
 */
export const CC_NODE_DEFAULTS = {
  isReadConfirmRequired: false
} as const satisfies Partial<CcNodeData>;

/**
 * Resolve omitted fields of a node's data to their designer defaults.
 *
 * Every path into the editor store (hydrating a stored definition, adding a
 * node from the toolbar) runs through this, so node data is always explicit:
 * the serialized definition carries exactly the values the config panels
 * display, and the backend never has to guess what an omitted field meant.
 * Explicitly-set values — including `false` — are never overwritten.
 *
 * The returned object is a deep copy of the (normalized) input: store state
 * hydrated through this function never aliases the caller's data, so a host
 * mutating the definition it passed in cannot rewrite editor state behind
 * zustand's back (`core/immer` disables auto-freeze, so nothing would throw).
 */
export function normalizeNodeData<K extends NodeKind>(kind: K, data: NodeDataMap[K], businessKind?: string): NodeDataMap[K] {
  switch (kind) {
    case "approval": {
      // A sequential queue has no parallel lane: the backend rejects a
      // sequential node configured with the "parallel" add-assignee type at
      // deploy, so the expanded default must not include it.
      const isSequential = (data as ApprovalNodeData).approvalMethod === "sequential";
      const defaultAddAssigneeTypes = isSequential
        ? APPROVAL_NODE_DEFAULTS.addAssigneeTypes.filter(type => type !== "parallel")
        : [...APPROVAL_NODE_DEFAULTS.addAssigneeTypes];

      const approvalData: ApprovalNodeData = {
        ...APPROVAL_NODE_DEFAULTS,
        ...(data as ApprovalNodeData),
        addAssigneeTypes:
          (data as ApprovalNodeData).addAssigneeTypes ?? defaultAddAssigneeTypes
      };

      if (approvalData.groupQuorum) {
        approvalData.groupQuorum = { ...GROUP_QUORUM_DEFAULTS, ...approvalData.groupQuorum };
      }

      // The engine treats rollbackType "none" as deny-by-configuration
      // (ValidateRollbackTarget refuses every target), which the editor models
      // as the isRollbackAllowed switch instead — its target-type select
      // deliberately does not offer "none", because pairing it with
      // isRollbackAllowed=true would configure a rollback button that always
      // fails. Fold the wire value into the switch's canonical form.
      if (approvalData.rollbackType === "none") {
        approvalData.isRollbackAllowed = false;
        approvalData.rollbackType = APPROVAL_NODE_DEFAULTS.rollbackType;
      }

      if (businessKind) {
        delete approvalData.rollbackDataStrategy;
      }

      return structuredClone(approvalData) as NodeDataMap[K];
    }

    case "handle": {
      const handleData: HandleNodeData = { ...HANDLE_NODE_DEFAULTS, ...(data as HandleNodeData) };

      return structuredClone(handleData) as NodeDataMap[K];
    }

    case "cc": {
      const ccData: CcNodeData = { ...CC_NODE_DEFAULTS, ...(data as CcNodeData) };

      return structuredClone(ccData) as NodeDataMap[K];
    }

    case "start": {
      const startData: StartNodeData = { ...(data as StartNodeData) };

      if (businessKind) {
        delete startData.fieldPermissions;
      }

      return structuredClone(startData) as NodeDataMap[K];
    }

    default: {
      return structuredClone(data);
    }
  }
}
