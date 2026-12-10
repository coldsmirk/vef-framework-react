import type { FlowDefinition } from "@vef-framework-react/approval-flow-editor";
import type { WindowRule } from "@vef-framework-react/calendar";
import type { FormSchema } from "@vef-framework-react/form-editor";

import type { BusinessBindingConfig, FormStorage, InitiatorParams, StorageMode, VoidPolicy } from "../../../types";

/**
 * The flow-settings half of the designer draft — everything
 * `approval/flow.create` / `update` consumes.
 */
export interface FlowDraftBasic {
  tenantId: string;
  /**
   * Offers the flow to every tenant; fixed once the flow is created.
   */
  isShared: boolean;
  code: string;
  name: string;
  categoryId: string;
  icon?: string;
  description?: string;
  labels: Record<string, string>;
  businessKind?: string;
  businessBinding?: BusinessBindingConfig;
  adminUserIds: string[];
  isAllInitiationAllowed: boolean;
  instanceTitleTemplate: string;
  initiationWindow?: WindowRule;
  voidPolicy?: VoidPolicy;
  voidFlowCode?: string;
}

/**
 * The complete designer draft: flow settings plus the deployable definition.
 * The wizard assembles it across steps and the submit chain turns it into
 * `create`/`update` → `deploy` → optional `publish_version`.
 */
export interface FlowDraft {
  /**
   * Present when redesigning an existing flow.
   */
  flowId?: string;
  basic: FlowDraftBasic;
  initiators: InitiatorParams[];
  storageMode: StorageMode;
  /**
   * The name the flow's projection tables derive from under table storage.
   */
  formTableName: string;
  /**
   * The flow's table-storage state as loaded; absent for a new flow or one
   * without a table name.
   */
  formStorage?: FormStorage;
  formSchema: FormSchema | null;
  flowDefinition: FlowDefinition;
}

export const EMPTY_FLOW_DEFINITION: FlowDefinition = { nodes: [], edges: [] };

/**
 * Mirrors the backend's storage table name rule (`storage.ValidateTableName`):
 * lowercase words joined by single underscores, starting with a letter.
 */
export const FORM_TABLE_NAME_PATTERN = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

/**
 * The longest storage table name, so every detail table's name still fits
 * the database's identifier limit.
 */
export const FORM_TABLE_NAME_MAX_LENGTH = 24;

/**
 * Derives a storage table name from a flow code: lower-cased, every run of
 * other characters an underscore, a leading digit dropped, cut to the length
 * limit. Empty when the code holds no usable character.
 */
export function suggestFormTableName(code: string): string {
  return code
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replace(/^[\d_]+/, "")
    .slice(0, FORM_TABLE_NAME_MAX_LENGTH)
    .replace(/_+$/, "");
}

/**
 * Why a storage table name cannot be saved; undefined when it can.
 */
export function formTableNameIssue(name: string): string | undefined {
  if (name === "") {
    return "独立表存储需要填写存储表名";
  }

  if (name.length > FORM_TABLE_NAME_MAX_LENGTH) {
    return `存储表名不能超过 ${FORM_TABLE_NAME_MAX_LENGTH} 个字符`;
  }

  if (!FORM_TABLE_NAME_PATTERN.test(name)) {
    return "存储表名只能使用小写字母、数字和单个下划线，并以字母开头、不以下划线结尾";
  }

  return undefined;
}

/**
 * Whether the flow's projection tables exist; the table name is then fixed.
 */
export function hasFormTables(draft: FlowDraft): boolean {
  return Boolean(draft.formStorage?.versionId);
}

/**
 * The storage table name a draft is saved with. Table storage needs it; while
 * the tables exist it must be restated unchanged, whatever the mode. A JSON
 * flow without tables saves none, so a name typed and then abandoned does not
 * stay reserved.
 */
export function formTableNameForSubmit(draft: FlowDraft): string {
  if (hasFormTables(draft)) {
    return draft.formStorage?.tableName ?? "";
  }

  return draft.storageMode === "table" && !draft.basic.businessKind ? draft.formTableName.trim() : "";
}

export function createEmptyDraft(tenantId: string): FlowDraft {
  return {
    basic: {
      tenantId,
      isShared: false,
      code: "",
      name: "",
      categoryId: "",
      labels: {},
      adminUserIds: [],
      isAllInitiationAllowed: false,
      instanceTitleTemplate: ""
    },
    initiators: [],
    storageMode: "json",
    formTableName: "",
    formSchema: null,
    flowDefinition: EMPTY_FLOW_DEFINITION
  };
}

/**
 * Mirrors the backend's business-identifier whitelist
 * (`approval.ValidateBusinessIdentifier`): table / column names must be plain
 * SQL identifiers.
 */
export const BUSINESS_IDENTIFIER_PATTERN = /^[A-Z_]\w{0,62}$/i;

/**
 * Check direct field substitutions used by the title input. Advanced Go
 * templates may rebind dot; only the server can parse those authoritatively.
 */
export function missingTitleField(template: string, fields: ReadonlyArray<{ key: string }>): string | undefined {
  const actions = template.matchAll(/\{\{(?<action>[\s\S]*?)\}\}/g).map(match => match.groups?.action?.trim() ?? "").toArray();

  if (actions.some(action => !/^\$?\.[\p{L}\p{N}_.]+$/u.test(action))) {
    return undefined;
  }

  const keys = new Set(fields.map(field => field.key));

  for (const action of actions) {
    const key = /^\$?\.formData\.(?<key>[^.]+)/u.exec(action)?.groups?.key;

    if (key && !keys.has(key)) {
      return key;
    }
  }

  return undefined;
}

/**
 * The initiator rules a draft should be saved with.
 *
 * A flow open to everyone carries none: the two settings are mutually exclusive
 * server-side, because initiation permission short-circuits on the flag and
 * never reads the rules — saved rules would show a restriction that does not
 * hold. The draft still keeps whatever was typed, so toggling the switch back
 * does not lose it; the rules are dropped only on the way out, the same way a
 * standalone flow drops its in-progress business binding.
 *
 * Rules with nothing selected are incomplete and never sent. Validation and
 * submit both read this, so what the wizard accepts is exactly what it saves.
 */
export function initiatorsForSubmit(draft: FlowDraft): InitiatorParams[] {
  if (draft.basic.isAllInitiationAllowed) {
    return [];
  }

  return draft.initiators.filter(rule => rule.ids.length > 0);
}

/**
 * Client-side pre-check of the backend binding save gate
 * (`binding.NormalizeConfig`): table, key columns, status column and
 * instance-id column are mandatory, every name must be a plain SQL
 * identifier, and status-mapping values must not be blank.
 */
export function isBindingValid(binding: BusinessBindingConfig | undefined): boolean {
  if (!binding) {
    return false;
  }

  const identifiers = [
    binding.tableName,
    ...binding.keyColumns,
    binding.statusColumn,
    ...binding.instanceIdColumn === undefined ? [] : [binding.instanceIdColumn],
    ...binding.startedAtColumn !== undefined && binding.startedAtColumn !== "" ? [binding.startedAtColumn] : [],
    ...binding.finishedAtColumn !== undefined && binding.finishedAtColumn !== "" ? [binding.finishedAtColumn] : []
  ];

  return binding.keyColumns.length > 0
    && binding.instanceIdColumn !== undefined
    && binding.instanceIdColumn !== ""
    && identifiers.every(identifier => BUSINESS_IDENTIFIER_PATTERN.test(identifier))
    && Object.values(binding.statusMapping ?? {}).every(value => value === undefined || value.trim() !== "");
}
