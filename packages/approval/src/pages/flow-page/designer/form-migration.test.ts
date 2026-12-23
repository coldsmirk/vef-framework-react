import type { FormFieldDefinition } from "@vef-framework-react/approval-flow-editor";
import type { Block, FormSchema } from "@vef-framework-react/form-editor";

import type { FormMigrationChange, FormMigrationPreview, RetiredFormField } from "../../../types";

import {
  effectiveDrops,
  emptyRow,
  keysByNodeId,
  missingConversions,
  needsMigrationDialog,
  parseDefault,
  renameCandidates,
  retiredLabel,
  rowExpression,
  suggestRenames,
  toFieldMigrations,
  toLayout
} from "./form-migration";

function schema(children: Block[]): FormSchema {
  return {
    id: "form",
    version: 2,
    presentations: { pc: { children } }
  };
}

function text(id: string, key: string): Block {
  return {
    id,
    type: "textfield",
    key,
    label: key
  };
}

function table(id: string, key: string, columns: Block[]): Block {
  return {
    id,
    type: "subform",
    variant: "stack",
    key,
    label: key,
    template: columns
  };
}

/**
 * A form of one detail table (node "t") with one column (node "c").
 */
function tableForm(tableKey: string, columnKey: string): FormSchema {
  const column = text("c", columnKey);

  return schema([table("t", tableKey, [column])]);
}

function added(key: string): FormMigrationChange {
  return {
    key,
    change: "added",
    after: { type: "text" },
    isRuleRequired: false
  };
}

function removed(key: string): FormMigrationChange {
  return {
    key,
    change: "removed",
    isRuleRequired: false,
    isRetained: true
  };
}

function preview(changes: FormMigrationChange[], retired: RetiredFormField[] = []): FormMigrationPreview {
  return {
    baseVersionId: "v1",
    changes,
    retired,
    instanceCount: 0,
    failures: []
  };
}

const dateChange: FormMigrationChange = {
  key: "due",
  change: "retyped",
  before: { type: "text" },
  after: { type: "date" },
  isRuleRequired: true
};

describe("keysByNodeId", () => {
  it("keys fields by node id and detail-table columns by their table path", () => {
    const form = tableForm("lines", "amount");
    const keys = keysByNodeId({ ...form, presentations: { pc: { children: [text("a", "reason"), ...form.presentations.pc.children] } } });

    expect([...keys]).toEqual([["a", "reason"], ["t", "lines"], ["c", "lines.amount"]]);
  });

  it("answers nothing without a schema", () => {
    expect(keysByNodeId(null).size).toBe(0);
  });
});

describe("suggestRenames", () => {
  it("pairs a field whose key was edited with the key it replaced", () => {
    const renames = suggestRenames(
      schema([text("a", "reason")]),
      schema([text("a", "purpose")]),
      [added("purpose"), removed("reason")]
    );

    expect(renames).toEqual({ purpose: "reason" });
  });

  it("leaves a replaced field alone: a new node is a new field", () => {
    const renames = suggestRenames(
      schema([text("a", "reason")]),
      schema([text("b", "purpose")]),
      [added("purpose"), removed("reason")]
    );

    expect(renames).toEqual({});
  });

  it("pairs a renamed column within its table by the source column's own key", () => {
    const renames = suggestRenames(
      tableForm("lines", "amount"),
      tableForm("lines", "price"),
      [added("lines.price"), removed("lines.amount")]
    );

    expect(renames).toEqual({ "lines.price": "amount" });
  });

  it("pairs the columns of a table the preview already reads from its source", () => {
    const renames = suggestRenames(
      tableForm("lines", "amount"),
      tableForm("items", "price"),
      [
        {
          key: "items",
          change: "renamed",
          from: "lines",
          isRuleRequired: false
        },
        added("items.price"),
        removed("items.amount")
      ]
    );

    expect(renames).toEqual({ "items.price": "amount" });
  });

  it("pairs a renamed table before its columns are diffed", () => {
    const renames = suggestRenames(
      tableForm("lines", "amount"),
      tableForm("items", "price"),
      [
        {
          key: "items",
          change: "added",
          isRuleRequired: false
        },
        removed("lines")
      ]
    );

    expect(renames).toEqual({ items: "lines" });
  });
});

describe("renameCandidates", () => {
  const baseFields: FormFieldDefinition[] = [
    {
      key: "reason",
      kind: "input",
      label: "原因"
    },
    {
      key: "lines",
      kind: "table",
      label: "明细"
    }
  ] as FormFieldDefinition[];
  const draftFields: FormFieldDefinition[] = [
    {
      key: "purpose",
      kind: "input",
      label: "用途"
    },
    {
      key: "items",
      kind: "table",
      label: "条目"
    }
  ] as FormFieldDefinition[];
  const changes = preview([removed("reason"), removed("lines"), removed("items.amount"), removed("other.amount")]);

  it("offers removed fields of the same kind", () => {
    expect(renameCandidates("purpose", changes, baseFields, draftFields)).toEqual(["reason"]);
    expect(renameCandidates("items", changes, baseFields, draftFields)).toEqual(["lines"]);
  });

  it("offers a column the removed columns of its own table", () => {
    expect(renameCandidates("items.price", changes, baseFields, draftFields)).toEqual(["amount"]);
  });

  it("offers what was retired before as well", () => {
    const retired = preview([removed("reason")], [
      {
        key: "note",
        label: "备注",
        isTable: false
      },
      {
        key: "costs",
        label: "费用",
        isTable: true
      },
      {
        key: "items.size",
        label: "规格",
        isTable: false
      }
    ]);

    expect(renameCandidates("purpose", retired, baseFields, draftFields)).toEqual(["reason", "note"]);
    expect(renameCandidates("items", retired, baseFields, draftFields)).toEqual(["costs"]);
    expect(renameCandidates("items.price", retired, baseFields, draftFields)).toEqual(["size"]);
  });
});

describe("effectiveDrops", () => {
  const chosen = new Set(["reason", "note"]);
  const note: RetiredFormField = {
    key: "note",
    label: "备注",
    isTable: false
  };

  it("names the chosen columns that would stay", () => {
    const current = preview([removed("reason"), removed("other")], [note]);

    expect(effectiveDrops(chosen, current)).toEqual(["reason", "note"]);
  });

  it("forgets a choice a rename or a new field has overtaken", () => {
    const taken = preview([{ ...removed("reason"), isRetained: undefined }]);

    expect(effectiveDrops(chosen, taken)).toEqual([]);
  });
});

describe("retiredLabel", () => {
  const labels = new Map([["items", "条目"]]);

  it("leads a detail-table column with its table", () => {
    expect(retiredLabel({
      key: "items.size",
      label: "规格",
      isTable: false
    }, labels)).toBe("条目 / 规格");
    expect(retiredLabel({
      key: "note",
      label: "备注",
      isTable: false
    }, labels)).toBe("备注");
  });
});

describe("needsMigrationDialog", () => {
  const removal = preview([removed("reason")]);

  it("asks whenever a field is removed, renamed or retyped", () => {
    expect(needsMigrationDialog(removal)).toBe(true);
    expect(needsMigrationDialog(preview([dateChange]))).toBe(true);
  });

  it("does not ask for added fields alone", () => {
    const addition = preview([added("note")]);

    expect(needsMigrationDialog(addition)).toBe(false);
  });

  it("asks for a restored field only when its type changed", () => {
    const restored: FormMigrationChange = {
      key: "note",
      change: "restored",
      after: { type: "text" },
      isRuleRequired: false
    };

    expect(needsMigrationDialog(preview([restored]))).toBe(false);
    expect(needsMigrationDialog(preview([{ ...restored, isRuleRequired: true }]))).toBe(true);
  });

  it("does not ask before any version is published", () => {
    expect(needsMigrationDialog({ ...removal, baseVersionId: undefined })).toBe(false);
  });
});

describe("toLayout", () => {
  it("renders a date format as the backend's reference-time layout", () => {
    expect(toLayout("YYYY/MM/DD HH:mm:ss")).toBe("2006/01/02 15:04:05");
  });
});

describe("rowExpression", () => {
  it("writes nothing for a value carried as it is", () => {
    expect(rowExpression(emptyRow("due"), { type: "date" })).toBeUndefined();
  });

  it("parses text into a date with the chosen format", () => {
    const row = {
      ...emptyRow("due"),
      preset: "text_to_date" as const,
      dateFormat: "YYYY/MM/DD"
    };

    expect(rowExpression(row, { type: "date" })).toBe("value == nil || value == \"\" ? nil : date(string(value), \"2006/01/02\")");
  });

  it("parses text into the column's number kind", () => {
    const row = { ...emptyRow("amount"), preset: "text_to_number" as const };

    expect(rowExpression(row, { type: "integer" })).toBe("value == nil || value == \"\" ? nil : int(value)");
    expect(rowExpression(row, { type: "decimal", scale: 2 })).toBe("value == nil || value == \"\" ? nil : float(value)");
  });

  it("maps old values to new ones, one pair a line, keeping = in the new value", () => {
    const row = {
      ...emptyRow("status"),
      preset: "value_map" as const,
      valueMapText: "A = approved\n\nB=x=y\n=ignored"
    };

    expect(rowExpression(row, { type: "string", length: 32 })).toBe("value == nil ? nil : {\"A\": \"approved\", \"B\": \"x=y\"}[string(value)]");
  });

  it("writes nothing for an empty value map or a blank custom expression", () => {
    expect(rowExpression({ ...emptyRow("status"), preset: "value_map" }, undefined)).toBeUndefined();
    expect(rowExpression({
      ...emptyRow("status"),
      preset: "custom",
      expression: "  "
    }, undefined)).toBeUndefined();
  });

  it("clears the value", () => {
    expect(rowExpression({ ...emptyRow("due"), preset: "clear" }, { type: "date" })).toBe("nil");
  });
});

describe("parseDefault", () => {
  it("reads a number for a numeric column", () => {
    expect(parseDefault(" 3 ", { type: "integer" })).toBe(3);
    expect(parseDefault("abc", { type: "decimal" })).toBe("abc");
  });

  it("reads true and false for a boolean column", () => {
    expect(parseDefault("false", { type: "boolean" })).toBe(false);
  });

  it("keeps text and leaves an empty value unset", () => {
    expect(parseDefault("2000-01-01", { type: "date" })).toBe("2000-01-01");
    expect(parseDefault("  ", { type: "date" })).toBeUndefined();
  });
});

describe("toFieldMigrations", () => {
  it("turns rows into rules, skipping those that carry nothing", () => {
    const rows = [
      { ...emptyRow("purpose"), from: "reason" },
      {
        ...emptyRow("due"),
        preset: "text_to_date" as const,
        defaultText: "2000-01-01"
      },
      { ...emptyRow("note"), defaultText: "ignored without a conversion" }
    ];

    expect(toFieldMigrations(rows, [added("purpose"), dateChange])).toEqual([
      { key: "purpose", from: "reason" },
      {
        key: "due",
        expr: "value == nil || value == \"\" ? nil : date(string(value), \"2006-01-02\")",
        default: "2000-01-01"
      }
    ]);
  });
});

describe("toFieldMigrations with a field replacing a removed one of the same key", () => {
  it("reads the default in the new column's type", () => {
    const row = {
      ...emptyRow("amount"),
      from: "price",
      preset: "text_to_number" as const,
      defaultText: "0"
    };
    const renamed: FormMigrationChange = {
      key: "amount",
      change: "renamed",
      from: "price",
      after: { type: "integer" },
      isRuleRequired: true
    };

    expect(toFieldMigrations([row], [renamed, removed("amount")])[0]?.default).toBe(0);
  });
});

describe("missingConversions", () => {
  it("lists incompatible changes without a conversion", () => {
    expect(missingConversions([], [dateChange, added("note")])).toEqual(["due"]);
    expect(missingConversions([{ ...emptyRow("due"), preset: "clear" }], [dateChange])).toEqual([]);
  });
});
