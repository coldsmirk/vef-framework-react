import type { FlowDefinition } from "@vef-framework-react/approval-flow-editor";
import type { WindowRule } from "@vef-framework-react/calendar";
import type { FormSchema } from "@vef-framework-react/form-editor";

import type { FormStorage, InitiatorParams, VoidPolicy } from "../../../types";

/**
 * Whether a flow designs its own form or serves a business kind, whose
 * descriptor supplies the fields, the write-back and possibly the code. Fixed
 * once the flow is created.
 */
export type FlowMode = "form" | "business";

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
  mode: FlowMode;
  /**
   * The kind a business flow serves; unset until one is chosen, and always
   * unset for a form flow.
   */
  businessKind?: string;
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
  /**
   * The storage table name a new flow is created with; undefined creates it
   * without storage tables. An existing flow turns them on and off outside the
   * designer.
   */
  formTableName?: string;
  /**
   * An existing flow's storage tables, which follow the design being edited;
   * absent when it has none.
   */
  formStorage?: FormStorage;
  formSchema: FormSchema | null;
  flowDefinition: FlowDefinition;
}

export const EMPTY_FLOW_DEFINITION: FlowDefinition = { nodes: [], edges: [] };

export function createEmptyDraft(tenantId: string): FlowDraft {
  return {
    basic: {
      tenantId,
      isShared: false,
      code: "",
      name: "",
      categoryId: "",
      labels: {},
      mode: "form",
      adminUserIds: [],
      isAllInitiationAllowed: false,
      instanceTitleTemplate: ""
    },
    initiators: [],
    formSchema: null,
    flowDefinition: EMPTY_FLOW_DEFINITION
  };
}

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
