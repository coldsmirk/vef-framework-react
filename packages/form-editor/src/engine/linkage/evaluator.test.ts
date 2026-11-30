import type { Block, SubformNode } from "../../types";

import { deriveDefaultValues } from "./evaluator";

/**
 * Focused coverage for `deriveDefaultValues`' subform-row seeding. The broader
 * linkage-engine behavior lives in `index.spec.ts`; this file owns the
 * default-value derivation contract (typed blank seeds, host-row merging).
 */

function textfield(key: string): Block {
  return {
    id: `Field_${key}`,
    type: "textfield",
    key,
    label: key
  };
}

function subform(template: Block[], overrides: Partial<SubformNode> = {}): SubformNode {
  return {
    id: "Sub_lines",
    type: "subform",
    variant: "stack",
    key: "lines",
    template,
    ...overrides
  };
}

describe("deriveDefaultValues", () => {
  describe("host-supplied initial values", () => {
    it("never seeds a prototype slot for a prototype-named key", () => {
      // KEY_CHARSET is /^\w+$/, so "constructor" is a legal field key. Read
      // without an own-property guard, `({})["constructor"]` returns the Object
      // constructor — the input then renders "function Object() { [native code] }"
      // and JSON.stringify drops it, so the field submits empty.
      const values = deriveDefaultValues(
        { id: "Layer", children: [textfield("constructor"), textfield("toString")] },
        {}
      );

      expect(values).toEqual({ constructor: "", toString: "" });
    });

    it("still honors an own property with a prototype-shadowing name", () => {
      const values = deriveDefaultValues(
        { id: "Layer", children: [textfield("constructor")] },
        { constructor: "typed" }
      );

      expect(values.constructor).toBe("typed");
    });
  });

  describe("upload seeds", () => {
    it("seeds the empty value the widget itself emits when cleared", () => {
      // Three shapes used to mean "empty": "" (never touched, from the
      // catch-all), null (single-file, cleared) and [] (multi-file, cleared).
      // Under table storage a multi-file field is a `json` column, so "" was
      // not even the right type.
      const values = deriveDefaultValues({
        id: "Layer",
        children: [
          {
            id: "Field_one",
            type: "upload",
            key: "one",
            label: "one"
          },
          {
            id: "Field_many",
            type: "upload",
            key: "many",
            label: "many",
            maxCount: 3
          }
        ]
      });

      expect(values).toEqual({ one: null, many: [] });
    });
  });

  describe("typed blank seeds", () => {
    it("seeds dynamic rows.min rows with type-appropriate defaults per field type", () => {
      const node = subform(
        [
          textfield("name"),
          {
            id: "Field_qty",
            type: "number",
            key: "qty",
            label: "qty"
          },
          {
            id: "Field_active",
            type: "switch",
            key: "active",
            label: "active"
          },
          {
            id: "Field_tags",
            type: "checkbox-group",
            key: "tags",
            label: "tags"
          },
          {
            id: "Field_skills",
            type: "multi-select",
            key: "skills",
            label: "skills"
          },
          {
            id: "Field_dept",
            type: "tree-select",
            key: "dept",
            label: "dept"
          },
          {
            id: "Field_depts",
            type: "tree-multi-select",
            key: "depts",
            label: "depts"
          },
          {
            id: "Field_period",
            type: "daterange",
            key: "period",
            label: "period"
          }
        ],
        { rows: { mode: "dynamic", min: 1 } }
      );

      const values = deriveDefaultValues({ id: "F", children: [node] });

      expect(values.lines).toEqual([
        {
          name: "",
          qty: undefined,
          active: false,
          tags: [],
          skills: [],
          dept: "",
          depts: [],
          period: []
        }
      ]);
    });

    it("seeds static single fixed rows with snapshotted item cells and blank template cells", () => {
      const node = subform([textfield("note")], {
        rows: {
          mode: "fixed",
          item: { key: "item", title: "自查内容" },
          rowSource: {
            kind: "single",
            dataSource: {
              kind: "static",
              options: [
                { label: "条款一", value: "c1" },
                { label: "条款二", value: "c2" }
              ]
            }
          }
        }
      });

      const values = deriveDefaultValues({ id: "F", children: [node] });

      expect(values.lines).toEqual([
        { item: { value: "c1", label: "条款一" }, note: "" },
        { item: { value: "c2", label: "条款二" }, note: "" }
      ]);
    });

    it("seeds grouped static/ref fixed rows with both group and item snapshots in group order", () => {
      const node = subform([textfield("note")], {
        rows: {
          mode: "fixed",
          item: { key: "item", title: "检查项" },
          rowSource: {
            kind: "grouped",
            group: { key: "category", display: { kind: "column" } },
            groups: [
              {
                value: "basic",
                label: "基础项",
                dataSource: { kind: "static", options: [{ label: "条款一", value: "c1" }] }
              },
              {
                value: "empty",
                label: "空组",
                dataSource: { kind: "static", options: [] }
              },
              {
                value: "safety",
                label: "安全项",
                dataSource: { kind: "ref", dataSourceId: "DS_safety" }
              }
            ]
          }
        }
      });

      const values = deriveDefaultValues({
        id: "F",
        children: [node],
        dataSources: [
          {
            id: "DS_safety",
            kind: "static",
            name: "安全条款",
            options: [{ label: "条款一", value: "c1" }]
          }
        ]
      });

      expect(values.lines).toEqual([
        {
          category: { value: "basic", label: "基础项" },
          item: { value: "c1", label: "条款一" },
          note: ""
        },
        {
          category: { value: "safety", label: "安全项" },
          item: { value: "c1", label: "条款一" },
          note: ""
        }
      ]);
    });

    it("seeds ref-to-static fixed rows from form dataSources and keeps stored initial rows intact", () => {
      const node = subform([textfield("note")], {
        rows: {
          mode: "fixed",
          item: { key: "item" },
          rowSource: {
            kind: "single",
            dataSource: { kind: "ref", dataSourceId: "DS_1" }
          }
        }
      });
      const dataSources = [
        {
          id: "DS_1",
          kind: "static" as const,
          name: "条款",
          options: [{ label: "条款一", value: "c1" }]
        }
      ];

      const fresh = deriveDefaultValues({
        id: "F",
        children: [node],
        dataSources
      });
      expect(fresh.lines).toEqual([{ item: { value: "c1", label: "条款一" }, note: "" }]);

      const stored = deriveDefaultValues(
        {
          id: "F",
          children: [node],
          dataSources
        },
        { lines: [{ item: { value: "old", label: "历史条款" }, note: "已整改" }] }
      );
      expect(stored.lines).toEqual([{ item: { value: "old", label: "历史条款" }, note: "已整改" }]);
    });

    it("seeds async fixed-row sources (single or grouped containing codeSet / remote) to an empty array until resolved", () => {
      const singleNode = subform([textfield("note")], {
        rows: {
          mode: "fixed",
          item: { key: "item" },
          rowSource: {
            kind: "single",
            dataSource: { kind: "codeSet", codeSet: "hosp.check" }
          }
        }
      });
      const groupedNode = subform([textfield("note")], {
        id: "Sub_2",
        key: "groupedLines",
        rows: {
          mode: "fixed",
          item: { key: "item" },
          rowSource: {
            kind: "grouped",
            group: { key: "group", display: { kind: "column" } },
            groups: [
              {
                value: "g1",
                label: "静态组",
                dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
              },
              {
                value: "g2",
                label: "字典组",
                dataSource: { kind: "codeSet", codeSet: "hosp.check" }
              }
            ]
          }
        }
      });

      const values = deriveDefaultValues({ id: "F", children: [singleNode, groupedNode] });
      expect(values.lines).toEqual([]);
      expect(values.groupedLines).toEqual([]);
    });
  });

  describe("host-supplied initial rows", () => {
    it("fills a row record missing a template key with the field's default", () => {
      const node = subform([textfield("name"), textfield("note")]);

      const values = deriveDefaultValues(
        { id: "F", children: [node] },
        { lines: [{ name: "alpha" }] }
      );

      // `note` was absent from the supplied row; the blank-row seed provides
      // its defined slot so TanStack Form never sees an uncontrolled field.
      expect(values.lines).toEqual([{ name: "alpha", note: "" }]);
    });

    it("keeps supplied row values over the blank seed", () => {
      const node = subform([
        textfield("name"),
        {
          id: "Field_active",
          type: "switch",
          key: "active",
          label: "active"
        }
      ]);

      const values = deriveDefaultValues(
        { id: "F", children: [node] },
        { lines: [{ name: "alpha", active: true }] }
      );

      expect(values.lines).toEqual([{ name: "alpha", active: true }]);
    });

    it("seeds each supplied row independently", () => {
      const node = subform([textfield("name")]);

      const values = deriveDefaultValues(
        { id: "F", children: [node] },
        { lines: [{}, { name: "beta" }] }
      );

      const rows = values.lines as Array<Record<string, unknown>>;
      expect(rows).toEqual([{ name: "" }, { name: "beta" }]);
      // Distinct row objects — a shared seed reference would alias edits.
      expect(rows[0]).not.toBe(rows[1]);
    });
  });
});
