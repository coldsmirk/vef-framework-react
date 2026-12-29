import type { AssigneeKind, CcKind, FlowDefinition, FormFieldDefinition, GroupingKind, KindDescriptor } from "@vef-framework-react/approval-flow-editor";
import type { ApprovalFormField } from "@vef-framework-react/approval-form-bridge";
import type { WindowRule } from "@vef-framework-react/calendar";
import type { FormSchema } from "@vef-framework-react/form-editor";

import type { FullAudited } from "./base";
import type { InitiatorKind, InstanceStatus, VersionStatus } from "./enums";
import type { VoidPolicy } from "./void";

/**
 * How a business kind writes approval state back to its records, mirroring
 * the Go `approval.BusinessBindingConfig`. The kind declares it in code
 * (`BusinessKindDescriptor.binding`) and deploy freezes it into the version;
 * a flow never carries one.
 */
export interface BusinessBindingConfig {
  tableName: string;
  keyColumns: string[];
  statusColumn: string;
  /**
   * Mandatory for business bindings: the engine uses it as a compare-and-set
   * fence so a stale instance cannot overwrite the state owned by a newer
   * approval round.
   */
  instanceIdColumn?: string;
  startedAtColumn?: string;
  finishedAtColumn?: string;
  /**
   * Translates instance statuses into host business status values. Missing
   * entries fall back to the instance-status string itself.
   */
  statusMapping?: Partial<Record<InstanceStatus, string>>;
}

/**
 * A flow definition record, mirroring the Go `approval.Flow`.
 */
export interface Flow extends FullAudited {
  /**
   * The kind the flow serves, absent for a form flow. Fixed at creation.
   */
  businessKind?: string;
  /**
   * The tenant that owns and manages the flow; it never changes.
   */
  tenantId: string;
  /**
   * Offers the flow to every tenant beside its own flows: any tenant starts
   * it like one of its own, and a flow of that tenant with the same code takes
   * its place there. A shared flow routes no task or CC to specific people.
   * Fixed at creation.
   */
  isShared: boolean;
  categoryId: string;
  code: string;
  name: string;
  icon?: string | null;
  description?: string | null;
  /**
   * Host-owned selection metadata (e.g. which app a flow belongs to, mobile
   * availability). The framework stores them verbatim and offers equality
   * filtering in the flow list queries; keys are restricted server-side to
   * `^[A-Za-z0-9]([A-Za-z0-9_-]*[A-Za-z0-9])?$` (≤63 chars), values to 256
   * characters.
   */
  labels?: Record<string, string>;
  adminUserIds: string[];
  isAllInitiationAllowed: boolean;
  instanceTitleTemplate: string;
  isActive: boolean;
  currentVersion: number;
  initiationWindow?: WindowRule | null;
  voidPolicy?: VoidPolicy;
  voidFlowCode?: string | null;
}

/**
 * A versioned snapshot of a flow definition, mirroring `approval.FlowVersion`.
 */
export interface FlowVersion extends FullAudited {
  businessKind?: string;
  flowId: string;
  version: number;
  status: VersionStatus;
  description?: string | null;
  flowSchema?: FlowDefinition | null;
  /**
   * The host-owned form designer document, returned verbatim.
   */
  formSchema?: FormSchema | null;
  /**
   * The flat field list derived from `formSchema` at deploy — the only form
   * shape the framework itself consumes.
   */
  formFields?: FormFieldDefinition[] | null;
  publishedAt?: string | null;
  publishedBy?: string | null;
  /**
   * The kind's binding as it stood when the version was deployed.
   */
  businessBinding?: BusinessBindingConfig | null;
  /**
   * How the version's data derives from its base version's, captured at
   * deploy; absent for a version deployed while its flow had no storage
   * tables.
   */
  formMigration?: FormMigration | null;
}

/**
 * One conversion rule of a design for a flow with storage tables, mirroring the Go
 * `approval.FieldMigration`. `key` names a field of the new design, or
 * `<tableField>.<column>` for a detail-table column.
 */
export interface FieldMigration {
  key: string;
  /**
   * The field of the published version the value comes from; omitted means
   * the same key. A detail-table rule names a detail table, a column rule a
   * column of the source row.
   */
  from?: string;
  /**
   * An expression in the backend's expression language, reading `value` (the
   * source value) and `row` (the source form data, or the source row of a
   * detail column); omitted carries the value as it is.
   */
  expr?: string;
  /**
   * Written when the expression fails or its result does not fit the column;
   * omitted writes NULL.
   */
  default?: unknown;
}

/**
 * What a design says about the existing data of a flow with storage tables,
 * as `deploy` and `preview_form_migration` take it.
 */
export interface FormMigrationRules {
  fields?: FieldMigration[];
  /**
   * The removed fields, or `<tableField>.<column>` for a detail-table column,
   * whose column or table goes for good. A removed field otherwise keeps its
   * column, retired, with the values it holds; one retired before may be named
   * too.
   */
  dropped?: string[];
}

/**
 * The conversion recorded on a version of a flow with storage tables, mirroring the Go
 * `approval.FormMigration`.
 */
export interface FormMigration extends FormMigrationRules {
  /**
   * The version that was published when this one was deployed.
   */
  baseVersionId?: string;
}

/**
 * A flow's storage tables, mirroring the Go `approval.FormStorage`: a flow
 * that has one keeps its form data in `apv_form_<tableName>`, and
 * `apv_form_<tableName>__<field>` for each detail table, beside the instances
 * themselves.
 */
export interface FormStorage {
  flowId: string;
  tableName: string;
  /**
   * The version whose structure the tables mirror; null until they are built,
   * which a flow's first publish does.
   */
  versionId?: string | null;
  /**
   * The tables have the structure of `versionId` but not every instance was
   * projected into it yet — a build or publish that stopped part way.
   */
  isStale: boolean;
}

/**
 * A projection column's dialect-independent type.
 */
export interface ColumnShape {
  type: "string" | "text" | "integer" | "decimal" | "boolean" | "date" | "datetime" | "json";
  length?: number;
  scale?: number;
}

/**
 * One difference a design makes to the storage tables against the published
 * version.
 */
export interface FormMigrationChange {
  /**
   * The field, or `<tableField>.<column>` for a detail-table column.
   */
  key: string;
  /**
   * `restored` is a field back under the key of a retired one, whose column it
   * continues.
   */
  change: "added" | "removed" | "restored" | "renamed" | "retyped";
  /**
   * The source a renamed field reads.
   */
  from?: string;
  /**
   * The source column's shape, present when the shape moved.
   */
  before?: ColumnShape;
  /**
   * The target column's shape, present for every scalar field and column the
   * design keeps or adds; a detail table has none.
   */
  after?: ColumnShape;
  /**
   * The column type changed incompatibly, so the design must say how the
   * existing values convert (a rule with an expression).
   */
  isRuleRequired: boolean;
  /**
   * A removed field's column stays with its values. Absent when the rules drop
   * it, or when a field of the design takes its key or column name.
   */
  isRetained?: boolean;
}

/**
 * A field an earlier version had, whose column the storage tables still keep.
 */
export interface RetiredFormField {
  /**
   * The field, or `<tableField>.<column>` for a detail-table column.
   */
  key: string;
  /**
   * The field's or the column's own label.
   */
  label: string;
  /**
   * A detail table, kept as a child table.
   */
  isTable: boolean;
}

/**
 * Values of one field that did not fit their column, with a few samples.
 */
export interface ConversionFailure {
  key: string;
  count: number;
  samples?: Array<{ instanceNo: string; value: unknown }>;
}

/**
 * What building the storage tables wrote (`enable_form_table`,
 * `rebuild_form_table`), or would write (`preview_form_table`): how many
 * instances, and the values that do not fit their column.
 */
export interface FormTableReport {
  instanceCount: number;
  failures: ConversionFailure[];
}

/**
 * The answer of `approval/flow.preview_form_migration`: the changes against
 * the published version, the fields retired before it, and the existing values
 * the rules fail to convert.
 */
export interface FormMigrationPreview extends FormTableReport {
  /**
   * The published version compared against; absent when none is published.
   */
  baseVersionId?: string;
  changes: FormMigrationChange[];
  retired: RetiredFormField[];
}

/**
 * Parameters for `approval/flow.preview_form_migration`.
 */
export interface PreviewFormMigrationParams {
  flowId: string;
  formSchema?: FormSchema;
  formMigration?: FormMigrationRules;
}

/**
 * The version-list projection of a flow version, mirroring
 * `shared.FlowVersionSummary`: identity and lifecycle metadata without the
 * definition payloads. A single version's full definition is fetched through
 * `get_graph` with an explicit `versionId`.
 */
export interface FlowVersionSummary {
  id: string;
  flowId: string;
  version: number;
  status: VersionStatus;
  description?: string | null;
  publishedAt?: string | null;
  publishedBy?: string | null;
  createdAt: string;
  createdBy: string;
}

/**
 * The assignee / CC / initiator / grouping kinds the running application accepts, as
 * served by `approval/flow.list_kind_options`. Each vocabulary is an open
 * registry on the backend — a host adds a kind by registering a resolver — so
 * this catalog, not a union in the client, is what the designer offers and
 * what a deploy will validate.
 */
export interface KindOptions {
  assignees: Array<KindDescriptor<AssigneeKind>>;
  ccs: Array<KindDescriptor<CcKind>>;
  initiators: Array<KindDescriptor<InitiatorKind>>;
  groupings: Array<KindDescriptor<GroupingKind>>;
}

/**
 * A registered business kind, mirroring the Go `approval.BusinessKindDescriptor`
 * — the contract the kind declares in code.
 */
export interface BusinessKindDescriptor {
  kind: string;
  label: string;
  formFields: ApprovalFormField[];
  /**
   * Set for a single-flow kind: each tenant runs one flow of the kind under
   * this code, which business code starts approvals by. Absent, several flows
   * of the kind may exist, each under a code its designer chooses.
   */
  flowCode?: string;
  /**
   * How the kind writes approval state back to its records; absent when it
   * writes nothing back.
   */
  binding?: BusinessBindingConfig;
  isVoidable: boolean;
}

/**
 * A flow initiator rule, mirroring `approval.FlowInitiator`.
 */
export interface FlowInitiator {
  id: string;
  flowId: string;
  kind: InitiatorKind;
  ids: string[];
}

/**
 * An initiator rule as submitted with create/update.
 */
export interface InitiatorParams {
  kind: InitiatorKind;
  ids: string[];
}

/**
 * Parameters for `approval/flow.create`.
 */
export interface CreateFlowParams {
  /**
   * The kind the flow serves, omitted for a form flow; fixed at creation.
   */
  businessKind?: string;
  tenantId: string;
  /**
   * Offers the flow to every tenant (`Flow.isShared`). Its code must then be
   * unique among the shared flows of every tenant.
   */
  isShared?: boolean;
  /**
   * The flow's code. May be omitted for a single-flow kind, whose flow takes
   * the kind's `flowCode`; any other code is refused for it, and its code is
   * refused to every other flow.
   */
  code?: string;
  name: string;
  categoryId: string;
  icon?: string;
  description?: string;
  labels?: Record<string, string>;
  adminUserIds?: string[];
  isAllInitiationAllowed: boolean;
  instanceTitleTemplate: string;
  initiators?: InitiatorParams[];
  initiationWindow?: WindowRule | null;
  voidPolicy?: VoidPolicy;
  voidFlowCode?: string | null;
  /**
   * Creates the flow with storage tables, built at its first publish and
   * named after this: lowercase words joined by single underscores, at most
   * 32 characters, unique across flows.
   */
  formTableName?: string;
}

/**
 * Parameters for `approval/flow.update`. Omitted `labels` clears the stored
 * set (full replace semantics). The code and the business kind are fixed at
 * creation.
 */
export interface UpdateFlowParams {
  flowId: string;
  name: string;
  icon?: string;
  description?: string;
  labels?: Record<string, string>;
  adminUserIds?: string[];
  isAllInitiationAllowed: boolean;
  instanceTitleTemplate: string;
  initiators?: InitiatorParams[];
  initiationWindow?: WindowRule | null;
  voidPolicy?: VoidPolicy;
  voidFlowCode?: string | null;
}

/**
 * Parameters for `approval/flow.deploy` — creates a new draft version from
 * the designed definition. `formSchema` is the host-owned designer document,
 * passed through opaque and optional (flows without forms exist).
 */
export interface DeployFlowParams {
  flowId: string;
  description?: string;
  flowDefinition: FlowDefinition;
  formSchema?: FormSchema;
  /**
   * How existing data converts into the design, for a flow with storage
   * tables, and which removed fields' columns go; a rule is required for every
   * incompatible column change the preview reports.
   */
  formMigration?: FormMigrationRules;
}

/**
 * Parameters for `approval/flow.enable_form_table`.
 */
export interface EnableFormTableParams {
  flowId: string;
  tableName: string;
}

/**
 * Parameters for the operations on a flow's storage tables as a whole:
 * `approval/flow.preview_form_table`, `rebuild_form_table` and
 * `disable_form_table`.
 */
export interface FormTableParams {
  flowId: string;
}

/**
 * Parameters for `approval/flow.publish_version`.
 */
export interface PublishVersionParams {
  versionId: string;
}

/**
 * Parameters for `approval/flow.toggle_active`.
 */
export interface ToggleFlowActiveParams {
  flowId: string;
  isActive: boolean;
}

/**
 * Search parameters for `approval/flow.find_flows`. Label filters are
 * equality predicates, AND-combined across pairs.
 */
export interface FlowSearch {
  /**
   * Narrows the list to the flows one tenant owns, its shared ones included.
   * Omitted, every tenant's are listed: flows are managed across tenants,
   * gated by permission.
   */
  tenantId?: string;
  /**
   * Adds to `tenantId`'s flows the shared flows of other tenants whose code it
   * has not taken for a flow of its own — every flow a start by code finds in
   * that tenant, which is what a picker of a tenant's usable flows needs.
   */
  includeShared?: boolean;
  businessKind?: string;
  categoryId?: string;
  keyword?: string;
  isActive?: boolean;
  labels?: Record<string, string>;
}

/**
 * The definition bundle returned by `approval/flow.get_graph`: the flow
 * record and the resolved version (carrying `flowSchema` / `formSchema`) —
 * the latest published version by default, or the version named by
 * `versionId` (the designer's edit seed).
 */
export interface FlowGraphBundle {
  flow: Flow | null;
  version: FlowVersion | null;
  /**
   * The flow's storage tables; absent when it has none.
   */
  formStorage?: FormStorage;
}
