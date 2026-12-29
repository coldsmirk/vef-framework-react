import type { ConditionBranchDefinition, FlowDefinition, FlowNode, FormFieldDefinition, NodeData, TaskNodeData } from "../types";

type FieldRenames = ReadonlyMap<string, string>;

/**
 * The fields whose key was edited between two inventories of one form: old key
 * to new key. A field is recognized by its `id`, which survives the edit. A key
 * that still names a field, or that named another one before, was not renamed —
 * that field keeps the references it has.
 */
export function findRenamedFields(previous: readonly FormFieldDefinition[], next: readonly FormFieldDefinition[]): FieldRenames {
  const previousKeys = new Set(previous.map(field => field.key));
  const nextKeys = new Set(next.map(field => field.key));
  const nextKeyById = new Map(next.map(field => [field.id, field.key]));
  const renames = new Map<string, string>();

  for (const { id, key } of previous) {
    const renamed = id === undefined ? undefined : nextKeyById.get(id);

    if (renamed !== undefined && !nextKeys.has(key) && !previousKeys.has(renamed)) {
      renames.set(key, renamed);
    }
  }

  return renames;
}

/**
 * Point every reference the nodes make to a renamed field at its new key, in
 * place. `contextSubjects` are the scalar condition subjects the engine resolves
 * before form data, which name no field. Returns whether anything changed.
 */
export function renameFieldReferences(nodes: readonly FlowNode[], renames: FieldRenames, contextSubjects: ReadonlySet<string>): boolean {
  return nodes.map(node => renameNodeReferences(node, renames, contextSubjects)).includes(true);
}

function renameNodeReferences(node: FlowNode, renames: FieldRenames, contextSubjects: ReadonlySet<string>): boolean {
  if (node.type === "end") {
    return false;
  }

  if (node.type === "condition") {
    return renameConditionSubjects(node.data.branches, renames, contextSubjects);
  }

  // A start node has permissions alone, a CC node no assignees.
  const { assignees, ccs } = node.data as TaskNodeData;

  return [
    renamePermissions(node.data, renames),
    renamePrincipalFields(assignees, renames),
    renamePrincipalFields(ccs, renames)
  ].includes(true);
}

function renameConditionSubjects(
  branches: ConditionBranchDefinition[] | undefined,
  renames: FieldRenames,
  contextSubjects: ReadonlySet<string>
): boolean {
  const groups = branches?.flatMap(branch => branch.conditionGroups ?? []) ?? [];
  const conditions = groups.flatMap(group => group.conditions);
  let changed = false;

  for (const condition of conditions) {
    const renamed = renames.get(condition.subject);
    const namesField = condition.kind === "field" && (condition.aggregate !== undefined || !contextSubjects.has(condition.subject));

    if (renamed !== undefined && namesField) {
      condition.subject = renamed;
      changed = true;
    }
  }

  return changed;
}

function renamePermissions<T extends string>(data: { fieldPermissions?: Record<string, T> }, renames: FieldRenames): boolean {
  const entries = Object.entries(data.fieldPermissions ?? {});
  // A new key may still carry the permission of a field deleted before.
  const taken = new Set(renames.values());

  if (entries.every(([key]) => !renames.has(key) && !taken.has(key))) {
    return false;
  }

  data.fieldPermissions = Object.fromEntries(
    entries
      .filter(([key]) => !taken.has(key))
      .map(([key, permission]) => [renames.get(key) ?? key, permission])
  ) as Record<string, T>;

  return true;
}

function renamePrincipalFields(rules: Array<{ formField?: string }> | undefined, renames: FieldRenames): boolean {
  let changed = false;

  if (!rules) {
    return changed;
  }

  for (const rule of rules) {
    const renamed = rule.formField === undefined ? undefined : renames.get(rule.formField);

    if (renamed !== undefined) {
      rule.formField = renamed;
      changed = true;
    }
  }

  return changed;
}

function missingPermissionKeys(data: NodeData | undefined, fieldKeys: ReadonlySet<string>): string[] {
  const permissions = data?.fieldPermissions as Record<string, string> | undefined;

  return Object.keys(permissions ?? {}).filter(key => !fieldKeys.has(key));
}

/**
 * Names every permission held for a field the form does not have, as one
 * comparable text; empty when there is none or the form is unknown.
 */
export function describeMissingFieldPermissions(nodes: readonly FlowNode[], formFields: readonly FormFieldDefinition[] | undefined): string {
  if (!formFields) {
    return "";
  }

  const fieldKeys = new Set(formFields.map(field => field.key));

  return nodes.flatMap(node => missingPermissionKeys(node.data, fieldKeys).map(key => `${node.id}:${key}`)).join("\n");
}

/**
 * The definition without the permissions of fields the form does not have,
 * which say nothing and which the backend refuses. An unknown form
 * (`undefined`) leaves the definition as it is.
 */
export function omitMissingFieldPermissions(definition: FlowDefinition, formFields: readonly FormFieldDefinition[] | undefined): FlowDefinition {
  if (!formFields) {
    return definition;
  }

  const fieldKeys = new Set(formFields.map(field => field.key));

  return {
    ...definition,
    nodes: definition.nodes.map(node => {
      const missing = new Set(missingPermissionKeys(node.data, fieldKeys));

      if (missing.size === 0) {
        return node;
      }

      const kept = Object.entries(node.data?.fieldPermissions ?? {}).filter(([key]) => !missing.has(key));

      return { ...node, data: { ...node.data, fieldPermissions: Object.fromEntries(kept) } } as typeof node;
    })
  };
}
