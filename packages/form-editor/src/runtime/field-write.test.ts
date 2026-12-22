import type {
  DateRangeField,
  FieldOption,
  KeyedFormField,
  NumberField,
  SwitchField,
  TextfieldField,
  UploadField
} from "../types";

import { describe, expect, it } from "vitest";

import { writeFieldValue } from "./field-write";

function formStub(current: unknown): { form: any; written: unknown[] } {
  const written: unknown[] = [];

  return {
    written,
    form: {
      getFieldValue: () => current,
      setFieldValue: (_name: string, value: unknown) => {
        written.push(value);
      }
    }
  };
}

function write(
  field: KeyedFormField,
  value: unknown,
  options: {
    current?: unknown;
    disabled?: boolean;
    fieldPermissions?: Record<string, "editable" | "visible" | "hidden">;
    knownOptions?: readonly FieldOption[];
  } = {}
): unknown[] {
  const { form, written } = formStub(options.current);

  writeFieldValue({
    disabled: options.disabled,
    fieldPermissions: options.fieldPermissions,
    form,
    key: "target",
    knownOptions: options.knownOptions,
    prefix: "",
    targetField: field,
    value
  });

  return written;
}

const textField: TextfieldField = {
  id: "f1",
  type: "textfield",
  key: "target"
};
const numberField: NumberField = {
  id: "f4",
  type: "number",
  key: "target"
};
const switchField: SwitchField = {
  id: "f5",
  type: "switch",
  key: "target"
};
const dayRangeField: DateRangeField = {
  id: "f11",
  type: "daterange",
  key: "target",
  granularity: "day"
};
const uploadField: UploadField = {
  id: "f19",
  type: "upload",
  key: "target"
};

describe("writeFieldValue guards and no-op bail", () => {
  it("normalizes and writes through to form state", () => {
    expect(write(numberField, "200")).toEqual([200]);
    expect(write(numberField, "", { current: 1 })).toEqual([undefined]);
    expect(write(switchField, "false", { current: true })).toEqual([false]);
    expect(write(textField, 42)).toEqual(["42"]);
  });

  it("bails when the normalized value deeply equals what the field holds", () => {
    expect(write(numberField, "200", { current: 200 })).toEqual([]);
    expect(write(dayRangeField, ["2026-04-01", "2026-04-15"], { current: ["2026-04-01", "2026-04-15"] })).toEqual([]);
  });

  it("skips writes on disabled forms, non-writable permissions, and upload fields", () => {
    expect(write(textField, "next", { disabled: true })).toEqual([]);
    expect(write(textField, "next", { fieldPermissions: { target: "visible" } })).toEqual([]);
    expect(write(textField, "next", { fieldPermissions: { target: "hidden" } })).toEqual([]);
    expect(write(textField, "next", { fieldPermissions: { target: "editable" } })).toEqual(["next"]);
    expect(write(uploadField, [{ id: "file-1" }])).toEqual([]);
  });
});
