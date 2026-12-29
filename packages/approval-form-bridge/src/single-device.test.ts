import type { Block, FormSchema } from "@vef-framework-react/form-editor";

import { describe, expect, it } from "vitest";

import { projectFormSchema } from "./project";

type FieldSketch = [key: string, label: string, type?: "textfield" | "number"];

function layerOf(fields: FieldSketch[]): { children: Block[] } {
  return {
    children: fields.map(([key, label, type = "textfield"]) => {
      return {
        id: `Field_${key}`,
        type,
        key,
        label
      };
    })
  };
}

function formOf(pc: FieldSketch[], mobile?: FieldSketch[]): FormSchema {
  return {
    id: "form",
    version: 2,
    presentations: { pc: layerOf(pc), ...mobile && { mobile: layerOf(mobile) } }
  };
}

function devicesOf(schema: FormSchema) {
  const { fields, formFields } = projectFormSchema(schema);
  const devices = fields.map(field => [field.key, field.device]);

  // The flow editor's inventory says the same.
  expect(formFields.map(field => [field.key, field.device])).toEqual(devices);

  return devices;
}

describe("fields one device presents alone", () => {
  it("names the device on them", () => {
    const schema = formOf([["shared", "共用"], ["pcOnly", "电脑"]], [["shared", "共用"], ["mobileOnly", "手机"]]);

    expect(devicesOf(schema)).toEqual([["shared", undefined], ["pcOnly", "pc"], ["mobileOnly", "mobile"]]);
  });

  it.each([
    ["mobile was never opened", formOf([["a", "甲"]])],
    ["mobile was opened and left empty", formOf([["a", "甲"]], [])],
    ["pc was left empty", formOf([], [["a", "甲"]])]
  ])("names no device while %s", (_, schema) => {
    expect(devicesOf(schema)).toEqual([["a", undefined]]);
  });

  it("identifies each field by the block presenting it, PC's where both devices do", () => {
    const schema = formOf([["shared", "共用"]], [["shared", "共用"], ["mobileOnly", "手机"]]);
    schema.presentations.mobile!.children[0]!.id = "Field_mobile_copy";

    expect(projectFormSchema(schema).formFields.map(field => field.id)).toEqual(["Field_shared", "Field_mobileOnly"]);
  });

  it("warns when a namesake waits on the other device under another key", () => {
    const { issues, valid } = projectFormSchema(formOf(
      [["note", "备注"], ["note2", "备注"], ["reason", "事由"]],
      [["remark", "备注"], ["remark2", "备注"], ["remark3", "备注"], ["reason", "原因"]]
    ));

    expect(valid).toBe(true);
    expect(issues).toEqual([
      {
        code: "cross_device_key_mismatch",
        severity: "warning",
        path: "remark",
        message: "移动端的「备注」(\"remark\")与 PC 端的同名字段(\"note\") Key 不同,会作为两个字段分别保存;若是同一个字段,请将两端的字段 Key 改成相同"
      },
      expect.objectContaining({ path: "remark2", message: expect.stringContaining("\"note2\"") })
    ]);
  });

  it("does not pair namesakes holding different kinds of value", () => {
    expect(projectFormSchema(formOf([["score", "得分"]], [["score2", "得分", "number"]])).issues).toEqual([]);
  });
});
