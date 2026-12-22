import type { FormDataSource, KeyedFormField, LinkageOperator } from "../../types";
import type { WritableTargetField } from "./validator";

import { canMatchCondition, canWriteLiteral, operatorsForField } from "./field-fit";
import { LINKAGE_OPERATORS, matchLeaf } from "./operators";

const BASE = { id: "F1", key: "v" } as const;

const TEXT: WritableTargetField = { ...BASE, type: "textfield" };
const NUMBER: WritableTargetField = { ...BASE, type: "number" };
const SWITCH: WritableTargetField = { ...BASE, type: "switch" };
const DAY: WritableTargetField = { ...BASE, type: "date" };
const MONTH: WritableTargetField = {
  ...BASE,
  type: "date",
  granularity: "month"
};
const DATETIME: WritableTargetField = { ...BASE, type: "datetime" };
const RANGE: WritableTargetField = { ...BASE, type: "daterange" };
const OPTIONS = { kind: "static" as const, options: [{ label: "甲", value: "a" }, { label: "一", value: 1 }] };
const SELECT: WritableTargetField = {
  ...BASE,
  type: "select",
  dataSource: OPTIONS
};
const MULTI: WritableTargetField = {
  ...BASE,
  type: "multi-select",
  dataSource: OPTIONS
};

describe("operatorsForField", () => {
  it("offers a number everything but 包含", () => {
    expect(operatorsForField(NUMBER)).not.toContain("contains");
    expect(operatorsForField(NUMBER)).toContain("gt");
  });

  it("compares a boolean by equality alone, as it is never empty", () => {
    expect(operatorsForField(SWITCH)).toEqual(["eq", "ne"]);
  });

  it("matches a list an entry at a time", () => {
    expect(operatorsForField(MULTI)).toEqual(["contains", "empty", "notEmpty"]);
    expect(operatorsForField(RANGE)).toEqual(["contains", "empty", "notEmpty"]);
  });

  it("only asks an upload whether it is empty", () => {
    const upload: KeyedFormField = { ...BASE, type: "upload" };

    expect(operatorsForField(upload)).toEqual(["empty", "notEmpty"]);
  });

  it("offers everything for text, dates and controls it does not know", () => {
    const custom = { ...BASE, type: "staff-picker" } as unknown as KeyedFormField;

    expect(operatorsForField(TEXT)).toEqual(LINKAGE_OPERATORS);
    expect(operatorsForField(DAY)).toEqual(LINKAGE_OPERATORS);
    expect(operatorsForField(custom)).toEqual(LINKAGE_OPERATORS);
  });
});

describe("canMatchCondition", () => {
  it("accepts an unfilled value and a comparison that takes none", () => {
    expect(canMatchCondition(NUMBER, "eq", "")).toBe(true);
    expect(canMatchCondition(NUMBER, "gt", undefined)).toBe(true);
    expect(canMatchCondition(NUMBER, "empty", "abc")).toBe(true);
  });

  it("accepts a numeric text for a number and refuses any other", () => {
    expect(canMatchCondition(NUMBER, "eq", "5")).toBe(true);
    expect(canMatchCondition(NUMBER, "gte", 5)).toBe(true);
    expect(canMatchCondition(NUMBER, "eq", "abc")).toBe(false);
    expect(canMatchCondition(NUMBER, "gt", "2026-05-01")).toBe(false);
  });

  it("holds a boolean to its two answers", () => {
    expect(canMatchCondition(SWITCH, "eq", true)).toBe(true);
    expect(canMatchCondition(SWITCH, "eq", "false")).toBe(true);
    expect(canMatchCondition(SWITCH, "eq", "是")).toBe(false);
  });

  it("refuses a boolean for any other control", () => {
    expect(canMatchCondition(TEXT, "eq", true)).toBe(false);
    expect(canMatchCondition(SELECT, "ne", false)).toBe(false);
  });

  it("holds a date to its granularity, except where part of it may match", () => {
    expect(canMatchCondition(DAY, "eq", "2026-05-01")).toBe(true);
    expect(canMatchCondition(DAY, "eq", "2026-05")).toBe(false);
    expect(canMatchCondition(DAY, "eq", "2026/05/01")).toBe(false);
    expect(canMatchCondition(MONTH, "eq", "2026-05")).toBe(true);
    expect(canMatchCondition(DAY, "contains", "2026-05")).toBe(true);
    expect(canMatchCondition(DAY, "gt", "2026-05")).toBe(true);
    expect(canMatchCondition(DATETIME, "lt", "下周")).toBe(false);
  });

  it("matches a list by one of its entries", () => {
    expect(canMatchCondition(MULTI, "contains", "a")).toBe(true);
    expect(canMatchCondition(MULTI, "contains", ["a"])).toBe(false);
    expect(canMatchCondition(RANGE, "contains", "2026-05-01")).toBe(true);
    expect(canMatchCondition(RANGE, "contains", "2026")).toBe(false);
  });

  it("holds a selection to its options where they are known", () => {
    const shared: FormDataSource[] = [
      {
        id: "DS1",
        name: "类别",
        kind: "static",
        options: OPTIONS.options
      }
    ];
    const byRef: WritableTargetField = {
      ...BASE,
      type: "select",
      dataSource: { kind: "ref", dataSourceId: "DS1" }
    };

    expect(canMatchCondition(SELECT, "eq", "1")).toBe(true);
    expect(canMatchCondition(SELECT, "eq", "z")).toBe(false);
    expect(canMatchCondition(byRef, "eq", "z", shared)).toBe(false);
    expect(canMatchCondition(byRef, "eq", "z")).toBe(true);
  });

  it("agrees with what the runtime does with the same comparison", () => {
    const cases: Array<[WritableTargetField, unknown, LinkageOperator, unknown]> = [
      [NUMBER, 5, "eq", "5"],
      [NUMBER, 5, "eq", "5.0"],
      [SWITCH, true, "eq", "1"],
      [DAY, "2026-04-15", "eq", "2026/04/15"],
      [SELECT, 1, "eq", "1"],
      [MULTI, ["a"], "contains", "a"]
    ];

    for (const [field, held, operator, value] of cases) {
      const matched = matchLeaf({
        kind: "leaf",
        sourceKey: "v",
        operator,
        value
      }, { v: held });

      expect(canMatchCondition(field, operator, value)).toBe(matched);
    }
  });
});

describe("canWriteLiteral", () => {
  it("accepts what the control stores and an empty value, which clears it", () => {
    expect(canWriteLiteral(NUMBER, "5")).toBe(true);
    expect(canWriteLiteral(NUMBER, "")).toBe(true);
    expect(canWriteLiteral(SWITCH, false)).toBe(true);
    expect(canWriteLiteral(SWITCH, "0")).toBe(true);
    expect(canWriteLiteral(DAY, "2026/05/01")).toBe(true);
    expect(canWriteLiteral(MULTI, ["a"])).toBe(true);
  });

  it("refuses what would leave the field empty instead", () => {
    expect(canWriteLiteral(NUMBER, "abc")).toBe(false);
    expect(canWriteLiteral(SWITCH, "是")).toBe(false);
    expect(canWriteLiteral(MULTI, "a")).toBe(false);
    expect(canWriteLiteral(SELECT, ["a"])).toBe(false);
    expect(canWriteLiteral(SELECT, "z")).toBe(false);
    expect(canWriteLiteral(DAY, "2026-05")).toBe(false);
  });
});
