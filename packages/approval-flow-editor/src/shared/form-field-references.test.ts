import type { FlowDefinition, FlowNode, FormFieldDefinition } from "../types";

import { describe, expect, it } from "vitest";

import { describeMissingFieldPermissions, findRenamedFields, omitMissingFieldPermissions, renameFieldReferences } from "./form-field-references";

function field(id: string | undefined, key: string): FormFieldDefinition {
  return {
    id,
    key,
    kind: "input",
    label: key
  };
}

const NO_CONTEXT = new Set<string>();

function approval(data: Extract<FlowNode, { type: "approval" }>["data"]): FlowNode {
  return {
    id: "a1",
    type: "approval",
    position: { x: 0, y: 0 },
    data
  };
}

function condition(aggregate?: "count"): FlowNode {
  return {
    id: "c1",
    type: "condition",
    position: { x: 0, y: 0 },
    data: {
      branches: [
        {
          id: "b1",
          label: "分支",
          priority: 1,
          conditionGroups: [
            {
              conditions: [
                {
                  kind: "field",
                  subject: "phone",
                  operator: "eq",
                  value: "1",
                  expression: "",
                  aggregate
                }
              ]
            }
          ]
        }
      ]
    }
  };
}

describe("findRenamedFields", () => {
  it("pairs the old and new key of one block", () => {
    expect([...findRenamedFields([field("F1", "phone"), field("F2", "name")], [field("F1", "mobile"), field("F2", "name")])])
      .toEqual([["phone", "mobile"]]);
  });

  it("does not take a deleted field and a new one for a rename", () => {
    expect(findRenamedFields([field("F1", "phone")], [field("F9", "mobile")]).size).toBe(0);
  });

  it("leaves both fields alone when a block joins an existing key", () => {
    expect(findRenamedFields([field("F1", "phone"), field("F2", "mobile")], [field("F1", "mobile")]).size).toBe(0);
  });

  it("leaves a key alone that the other device still presents", () => {
    expect(findRenamedFields([field("F1", "phone")], [field("F1", "mobile"), field("M1", "phone")]).size).toBe(0);
  });

  it("finds nothing in inventories without ids", () => {
    expect(findRenamedFields([field(undefined, "phone")], [field(undefined, "mobile")]).size).toBe(0);
  });
});

describe("renameFieldReferences", () => {
  const renames = new Map([["phone", "mobile"]]);

  it("moves permissions and the rules reading a principal from the field", () => {
    const node = approval({
      fieldPermissions: { phone: "required", name: "hidden" },
      assignees: [
        {
          kind: "form_field",
          formField: "phone",
          sortOrder: 0
        }
      ],
      ccs: [{ kind: "form_field", formField: "phone" }]
    });

    expect(renameFieldReferences([node], renames, NO_CONTEXT)).toBe(true);
    expect(node.data).toMatchObject({
      fieldPermissions: { mobile: "required", name: "hidden" },
      assignees: [{ formField: "mobile" }],
      ccs: [{ formField: "mobile" }]
    });
  });

  it("does not hand a field the permission left by a deleted one", () => {
    const node = approval({ fieldPermissions: { mobile: "hidden" } });

    renameFieldReferences([node], renames, NO_CONTEXT);

    expect(node.data.fieldPermissions).toEqual({});
  });

  it("moves conditions on the field but not those on a context subject of the same name", () => {
    expect(renameFieldReferences([condition()], renames, NO_CONTEXT)).toBe(true);
    expect(renameFieldReferences([condition()], renames, new Set(["phone"]))).toBe(false);
    expect(renameFieldReferences([condition("count")], renames, new Set(["phone"]))).toBe(true);
  });

  it("reports an unrelated node as unchanged", () => {
    expect(renameFieldReferences([approval({ fieldPermissions: { name: "hidden" } })], renames, NO_CONTEXT)).toBe(false);
  });
});

describe("missing field permissions", () => {
  const definition: FlowDefinition = {
    nodes: [
      {
        id: "a1",
        kind: "approval",
        position: { x: 0, y: 0 },
        data: { name: "审批", fieldPermissions: { phone: "required", name: "hidden" } }
      }
    ],
    edges: []
  };

  it("leaves out the permissions of fields the form does not have", () => {
    expect(omitMissingFieldPermissions(definition, [field("F2", "name")]).nodes[0]?.data).toEqual({ name: "审批", fieldPermissions: { name: "hidden" } });
    expect(omitMissingFieldPermissions(definition, []).nodes[0]?.data?.fieldPermissions).toEqual({});
  });

  it("keeps everything while the form is unknown", () => {
    expect(omitMissingFieldPermissions(definition, undefined)).toBe(definition);
    expect(describeMissingFieldPermissions([approval({ fieldPermissions: { phone: "required" } })], undefined)).toBe("");
  });
});
