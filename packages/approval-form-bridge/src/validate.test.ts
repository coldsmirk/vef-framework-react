import type { FormSchema } from "@vef-framework-react/form-editor";

import { createDefaultMobileRegistry, createDefaultRegistry } from "@vef-framework-react/form-editor";
import { describe, expect, it } from "vitest";

import { createApprovalRegistries } from "./registry";
import { validateApprovalProjection, validateApprovalSchema } from "./validate";

function schemaOf(children: FormSchema["presentations"]["pc"]["children"]): FormSchema {
  return {
    id: "Form_1",
    version: 2,
    presentations: { pc: { children } }
  };
}

describe("validateApprovalSchema", () => {
  it("short-circuits without projecting when the candidate is not a schema", () => {
    const result = validateApprovalSchema({ bogus: true }, createApprovalRegistries());

    expect(result.valid).toBe(false);
    expect(result.issues.length).toBeGreaterThan(0);
    expect(result.issues.every(issue => issue.severity === "error")).toBe(true);
  });

  it("accepts a projectable schema with no issues", () => {
    const result = validateApprovalSchema(schemaOf([
      {
        id: "F1",
        type: "textfield",
        key: "name",
        label: "姓名"
      }
    ]), createApprovalRegistries());

    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("merges structural and projection issues in one pass", () => {
    // A lookahead compiles in JavaScript, so the designer's structural pass
    // accepts it — only the projection layer rejects it, since the Go
    // backend's RE2 has no lookaround. This pins the gate's value for hosts
    // that run a custom (non-approval) registry.
    const registries = { pc: createDefaultRegistry(), mobile: createDefaultMobileRegistry() };
    const result = validateApprovalSchema(schemaOf([
      {
        id: "F1",
        type: "textfield",
        key: "code",
        label: "编码",
        validate: { pattern: String.raw`^(?=A)\w+$` }
      }
    ]), registries);

    expect(result.valid).toBe(false);
    expect(result.issues).toEqual([expect.objectContaining({ code: "pattern_unsupported", severity: "error" })]);
  });

  it("rejects a nested subform that the designer itself accepts", () => {
    const result = validateApprovalSchema(schemaOf([
      {
        id: "Sub",
        type: "subform",
        variant: "stack",
        key: "items",
        label: "明细",
        template: [
          {
            id: "Nested",
            type: "subform",
            variant: "stack",
            key: "parts",
            label: "子明细",
            template: [
              {
                id: "N1",
                type: "textfield",
                key: "part",
                label: "部件"
              }
            ]
          }
        ]
      }
    ]), createApprovalRegistries());

    expect(result.valid).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "nested_subform_unsupported" })])
    );
  });

  it("stays valid on warning-only projections", () => {
    const result = validateApprovalSchema(schemaOf([
      {
        id: "F1",
        type: "number",
        key: "amount",
        label: "金额",
        columnType: "decimal"
      }
    ]), createApprovalRegistries());

    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([expect.objectContaining({ code: "decimal_scale_missing", severity: "warning" })]);
  });

  it("accepts a configured remote option source without issues", () => {
    const result = validateApprovalSchema(schemaOf([
      {
        id: "F1",
        type: "select",
        key: "city",
        label: "城市",
        dataSource: { kind: "remote", request: { resource: "city", action: "list" } }
      }
    ]), createApprovalRegistries());

    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("reports a dangling option-source ref once, through the structural pass", () => {
    const result = validateApprovalSchema(schemaOf([
      {
        id: "F1",
        type: "select",
        key: "city",
        label: "城市",
        dataSource: { kind: "ref", dataSourceId: "missing" }
      }
    ]), createApprovalRegistries());

    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([expect.objectContaining({ code: "data_source_ref_unknown", severity: "warning" })]);
  });
});

describe("validateApprovalProjection", () => {
  it("reports the projection's contract issues", () => {
    const issues = validateApprovalProjection(schemaOf([
      {
        id: "F1",
        type: "textfield",
        key: "code",
        label: "编码",
        validate: { pattern: String.raw`^(?=A)\w+$` }
      }
    ]));

    expect(issues).toEqual([
      expect.objectContaining({
        code: "pattern_unsupported",
        path: "code",
        severity: "error"
      })
    ]);
  });

  it("leaves structural problems to the editor's own pass", () => {
    // A duplicate key is structural: validateSchema reports it, so the
    // projection layer must not repeat it in the editor's diagnostics.
    const issues = validateApprovalProjection(schemaOf([
      {
        id: "F1",
        type: "textfield",
        key: "name",
        label: "姓名"
      },
      {
        id: "F2",
        type: "textfield",
        key: "name",
        label: "姓名 2"
      }
    ]));

    expect(issues).toEqual([]);
  });
});
