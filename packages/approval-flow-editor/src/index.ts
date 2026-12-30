// Main component
export { ApprovalFlowEditor, type ApprovalFlowEditorProps } from "./components/approval-flow-editor";

// Constants
export { DEFAULT_NODE_DATA, isNodeKind, NODE_KIND_LABELS, NODE_KINDS, NODE_RULES, type NodeRule } from "./constants";

// Icons
export { ApprovalIcon, CcIcon, ConditionIcon, EndIcon, HandleIcon, StartIcon } from "./icons";

// Plugins
export type { EditorPlugins, PickerProps, TenantOption } from "./plugins";

// Per-field condition-operator compatibility table mirroring Go
// approval.ConditionOperatorsForField / IsOperatorValidForField.
export { getOperatorsForField, isOperatorValidForField } from "./shared/condition-operators";

export {
  validateFlowDefinition,
  type FlowValidationCode,
  type FlowValidationContext,
  type FlowValidationError
} from "./shared/flow-validation";

// The sentence a group quorum reads as, shared with the instance views.
export { describeGroupQuorum } from "./shared/group-quorum";

// Utilities
export { fromFlowDefinition, toFlowDefinition } from "./shared/serialization";
// Specifications
export {
  getAddableSpecifications,
  getAllSpecifications,
  getSpecification,
  type NodeSpecification
} from "./specifications";

// Store hooks for plugins/extensions. EditorStoreProvider stays internal:
// ApprovalFlowEditor mounts the provider itself, and a second one mounted by a
// host would create a split-brain store the canvas never reads.
export { useEditorStore, useEditorStoreApi, type EditorState } from "./store";

// Node accent colors (UI tokens — kept out of constants so non-UI layers stay pure)
export { NODE_KIND_COLORS } from "./styles/node-colors";

// Principal kinds — runtime helpers a host needs to build a complete picker map
// or settings UI without re-hardcoding the kind list.
export { isPrincipalKind, PRINCIPAL_KINDS } from "./types";

// The framework's own assignee / CC / grouping vocabularies — the fallback the editor
// offers when a host wires no catalog, exported so a host can extend rather
// than replace them.
export { BUILTIN_ASSIGNEE_KINDS, BUILTIN_CC_KINDS, BUILTIN_GROUPINGS } from "./types";

// Closed condition-operator vocabulary mirroring Go approval.ConditionOperator.
export { CONDITION_OPERATORS } from "./types";

// Types
export type {
  AddAssigneeType,
  NodeData as AnyNodeData,
  ApprovalMethod,
  ApprovalNode,
  ApprovalNodeData,
  AssigneeDefinition,
  AssigneeKind,
  CcDefinition,
  CcFieldPermission,
  CcKind,
  CcNode,
  CcNodeData,
  CcTiming,
  ConditionBranchDefinition,
  ConditionDefinition,
  ConditionGroup,
  ConditionKind,
  ConditionNodeData,
  ConditionOperator,
  ConsecutiveApproverAction,
  DateGranularity,
  EdgeDefinition,
  EmptyAssigneeAction,
  EndNodeData,
  ExecutionType,
  FieldKind,
  FieldOptionDefinition,
  FieldPermission,
  FlowDefinition,
  FlowEdge,
  FlowNode,
  FormFieldDefinition,
  GroupingKind,
  GroupQuorum,
  GroupRule,
  HandleNode,
  HandleNodeData,
  KindDescriptor,
  NodeDataMap,
  NodeDefinition,
  NodeKind,
  PassRule,
  PrincipalKind,
  RejectRule,
  RollbackDataStrategy,
  RollbackType,
  SameApplicantAction,
  SelectionMode,
  StartNode,
  StartNodeData,
  TaskNodeData,
  TimeoutAction
} from "./types";
