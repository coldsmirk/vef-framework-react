import type {
  Block,
  CheckboxField,
  FieldLinkageRule,
  FormField,
  FormSchema,
  LinkageOperator,
  TextfieldField,
  TreeSelectField
} from "../../types";
import type { DeviceRegistries } from "../registry/form-field-registry";
import type { FieldConversion } from "./convert-field";

import { defineFieldDefinition, definePropertyEntry } from "../../types";
import { createDefaultRegistry } from "../registry/defaults";
import { createDefaultMobileRegistry } from "../registry/defaults-mobile";
import { collectConversionTargets, collectNewLinkageIssues, convertFieldType } from "./convert-field";
import { findField } from "./walk";

const REGISTRIES: DeviceRegistries = { pc: createDefaultRegistry(), mobile: createDefaultMobileRegistry() };

function schemaOf(pc: Block[], mobile?: Block[]): FormSchema {
  return {
    id: "Form_1",
    version: 2,
    presentations: {
      pc: { children: pc },
      ...mobile !== undefined && { mobile: { children: mobile } }
    }
  };
}

function convert(
  schema: FormSchema,
  type: string,
  registries: DeviceRegistries = REGISTRIES,
  fieldId = "F1"
): FieldConversion {
  const conversion = convertFieldType({
    schema,
    device: "pc",
    fieldId,
    type,
    registries
  });

  if (conversion === undefined) {
    throw new TypeError(`no conversion to ${type}`);
  }

  return conversion;
}

function pcField(schema: FormSchema, id = "F1"): FormField | undefined {
  return findField(schema.presentations.pc, id);
}

function mobileField(schema: FormSchema, id = "M1"): FormField | undefined {
  return schema.presentations.mobile === undefined ? undefined : findField(schema.presentations.mobile, id);
}

function text(extra: Partial<TextfieldField> = {}): TextfieldField {
  return {
    id: "F1",
    type: "textfield",
    key: "amount",
    label: "金额",
    ...extra
  };
}

function showWhen(operator: LinkageOperator, value?: unknown): FieldLinkageRule {
  return {
    id: "Rule_1",
    trigger: {
      kind: "condition",
      condition: {
        kind: "leaf",
        sourceKey: "amount",
        operator,
        value
      }
    },
    actions: [{ type: "show" }]
  };
}

function typesOf(schema: FormSchema, fieldId = "F1", registries = REGISTRIES): string[] {
  return collectConversionTargets({
    schema,
    device: "pc",
    fieldId,
    registries
  }).map(definition => definition.config.type);
}

/**
 * A copy of the same field on the other device.
 */
const COPY = text({ id: "M1" });

describe("convertFieldType", () => {
  describe("settings", () => {
    it("keeps the field's identity, placement and linkage", () => {
      const linkage = { rules: [showWhen("notEmpty")] };
      const { schema } = convert(schemaOf([
        text({
          span: 2,
          stack: { width: { value: 50, unit: "%" } },
          labelPosition: "left",
          linkage
        })
      ]), "number");

      expect(pcField(schema)).toEqual({
        id: "F1",
        type: "number",
        key: "amount",
        label: "金额",
        span: 2,
        stack: { width: { value: 50, unit: "%" } },
        labelPosition: "left",
        linkage
      });
    });

    it("carries over what both controls have and names what the new one lacks", () => {
      const conversion = convert(schemaOf([
        text({
          placeholder: "请输入金额",
          helperText: "含税",
          size: "large",
          allowClear: true,
          prefixIcon: "wallet",
          validate: {
            required: true,
            message: "金额必填",
            maxLength: 10,
            pattern: String.raw`^\d+$`
          }
        })
      ]), "number");

      expect(pcField(conversion.schema)).toEqual({
        id: "F1",
        type: "number",
        key: "amount",
        label: "金额",
        placeholder: "请输入金额",
        helperText: "含税",
        size: "large",
        validate: { required: true, message: "金额必填" }
      });
      expect(conversion.droppedSettings).toEqual(["前缀图标", "允许清除", "最多字符数", "正则校验"]);
    });

    it("takes the new control's own name when the field was never named", () => {
      const { droppedSettings, schema } = convert(schemaOf([text({ label: "文本框" })]), "number");

      expect(pcField(schema)?.label).toBe("数字");
      expect(droppedSettings).toEqual([]);
    });

    it("does not report settings that were never turned on", () => {
      const { droppedSettings } = convert(schemaOf([text({ allowClear: false, validate: { required: false, pattern: "" } })]), "number");

      expect(droppedSettings).toEqual([]);
    });

    it("drops a pick the new control's list does not have", () => {
      const conversion = convert(schemaOf([text({ size: "large" })]), "switch");

      expect(pcField(conversion.schema)).not.toHaveProperty("size");
      expect(conversion.droppedSettings).toEqual(["尺寸"]);
    });

    it("does not read 必填 as 必须勾选", () => {
      const conversion = convert(schemaOf([text({ validate: { required: true } })]), "checkbox");

      expect((pcField(conversion.schema) as CheckboxField).validate).toBeUndefined();
      expect(conversion.droppedSettings).toEqual(["必填字段"]);
    });

    it("carries the options between selection controls", () => {
      const dataSource = { kind: "static" as const, options: [{ label: "甲", value: "a" }] };
      const { droppedSettings, schema } = convert(schemaOf([
        {
          id: "F1",
          type: "select",
          key: "amount",
          label: "类别",
          dataSource
        }
      ]), "checkbox-group");

      expect(pcField(schema)).toMatchObject({ type: "checkbox-group", dataSource });
      expect(droppedSettings).toEqual([]);
    });

    it("says when a flat control hides the lower option levels", () => {
      const tree: TreeSelectField = {
        id: "F1",
        type: "tree-select",
        key: "amount",
        label: "部门",
        dataSource: {
          kind: "static",
          options: [
            {
              label: "总部",
              value: "hq",
              children: [{ label: "研发", value: "rd" }]
            }
          ]
        }
      };
      const flat: TreeSelectField = { ...tree, dataSource: { kind: "static", options: [{ label: "总部", value: "hq" }] } };

      expect(convert(schemaOf([tree]), "select").hidesOptionLevels).toBe(true);
      expect(convert(schemaOf([tree]), "tree-multi-select").hidesOptionLevels).toBe(false);
      expect(convert(schemaOf([tree]), "textfield").hidesOptionLevels).toBe(false);
      expect(convert(schemaOf([flat]), "select").hidesOptionLevels).toBe(false);
    });

    it("converts a control the host registered by the settings it declares", () => {
      const pc = createDefaultRegistry();

      pc.register(defineFieldDefinition({
        config: {
          type: "staff-picker" as "textfield",
          name: "人员",
          group: "selection",
          keyed: true,
          create: () => { return { type: "staff-picker" as "textfield", label: "人员" }; }
        },
        Component: () => null,
        properties: [
          {
            id: "general",
            label: "通用",
            entries: [
              definePropertyEntry<TextfieldField, string | undefined>({
                id: "label",
                label: "标签",
                type: "text",
                read: field => field.label,
                write: (field, label) => { return { ...field, label }; }
              })
            ]
          }
        ]
      }));

      const conversion = convert(schemaOf([text({ placeholder: "请输入" })]), "staff-picker", { ...REGISTRIES, pc });

      expect(pcField(conversion.schema)).toEqual({
        id: "F1",
        type: "staff-picker",
        key: "amount",
        label: "金额"
      });
      expect(conversion.droppedSettings).toEqual(["占位符"]);
    });
  });

  describe("the other device", () => {
    it("changes its copy too when the new control holds another kind of value", () => {
      const conversion = convert(schemaOf(
        [text({ validate: { required: true } })],
        [
          text({
            id: "M1",
            label: "手机金额",
            placeholder: "点此填写",
            allowClear: true,
            validate: { required: true }
          })
        ]
      ), "number");

      expect(conversion.isTwinConverted).toBe(true);
      expect(conversion.droppedSettings).toEqual(["允许清除"]);
      expect(mobileField(conversion.schema)).toEqual({
        id: "M1",
        type: "number",
        key: "amount",
        label: "手机金额",
        placeholder: "点此填写",
        validate: { required: true }
      });
    });

    it("leaves its copy alone when both controls hold the same kind of value", () => {
      const dataSource = { kind: "static" as const, options: [{ label: "甲", value: "a" }] };
      const copy: Block = {
        id: "M1",
        type: "select",
        key: "amount",
        label: "类别",
        dataSource
      };
      const conversion = convert(schemaOf([{ ...copy, id: "F1" }], [copy]), "radio");

      expect(conversion.isTwinConverted).toBe(false);
      expect(pcField(conversion.schema)?.type).toBe("radio");
      expect(mobileField(conversion.schema)).toBe(copy);
    });

    it("clears a rule its copy could no longer share", () => {
      const copy: CheckboxField = {
        id: "M1",
        type: "checkbox",
        key: "amount",
        label: "同意",
        validate: { required: true }
      };
      const conversion = convert(schemaOf([{ ...copy, id: "F1" }], [copy]), "switch");

      expect(conversion.isTwinConverted).toBe(false);
      expect(conversion.droppedSettings).toEqual(["必须勾选"]);
      expect(mobileField(conversion.schema)).toEqual({
        id: "M1",
        type: "checkbox",
        key: "amount",
        label: "同意"
      });
    });

    it("uses the closest control where the device lacks the new one", () => {
      const conversion = convert(schemaOf([text()], [COPY]), "code-editor");

      expect(pcField(conversion.schema)?.type).toBe("code-editor");
      expect(mobileField(conversion.schema)?.type).toBe("textarea");
    });

    it("does not touch a same-key field that was already another kind", () => {
      const other: Block = {
        id: "M1",
        type: "switch",
        key: "amount",
        label: "开关"
      };

      const { schema } = convert(schemaOf([text()], [other]), "number");

      expect(mobileField(schema)).toBe(other);
    });
  });

  describe("what it refuses", () => {
    it("returns nothing for the same control, a control without a value, or an unknown one", () => {
      const schema = schemaOf([text()]);

      for (const type of ["textfield", "heading", "subform", "missing"]) {
        const conversion = convertFieldType({
          schema,
          device: "pc",
          fieldId: "F1",
          type,
          registries: REGISTRIES
        });

        expect(conversion).toBeUndefined();
      }
    });
  });
});

describe("collectConversionTargets", () => {
  it("offers every input of the device, the current one included, and nothing else", () => {
    const types = typesOf(schemaOf([text()]));

    expect(types).toContain("textfield");
    expect(types).toContain("upload");
    expect(types).toHaveLength(16);
    expect(types).not.toContain("button");
    expect(types).not.toContain("subform");
  });

  it("offers nothing for a block without a value", () => {
    expect(typesOf(schemaOf([
      {
        id: "F1",
        type: "heading",
        text: "标题"
      }
    ]))).toEqual([]);
  });

  it("leaves out a control the other device's copy has no counterpart for", () => {
    const mobile = createDefaultMobileRegistry();

    mobile.unregister("number");

    const registries = { ...REGISTRIES, mobile };
    const shared = schemaOf([text()], [COPY]);
    const alone = schemaOf([text()]);

    expect(typesOf(shared, "F1", registries)).not.toContain("number");
    expect(typesOf(alone, "F1", registries)).toContain("number");
  });
});

function issuesAfter(rule: FieldLinkageRule, type: string): string[] {
  const schema = schemaOf([
    text(),
    text({
      id: "F2",
      key: "note",
      label: "备注",
      linkage: { rules: [rule] }
    })
  ]);

  return collectNewLinkageIssues(schema, convert(schema, type).schema).map(issue => `${issue.path} ${issue.code}`);
}

describe("collectNewLinkageIssues", () => {
  it("reports a comparison the new control does not support", () => {
    expect(issuesAfter(showWhen("contains", "abc"), "number"))
      .toEqual(["node[F2].linkage.rules[0].trigger.condition.operator operator_unsupported"]);
  });

  it("reports a compared value the new control never holds", () => {
    expect(issuesAfter(showWhen("eq", "abc"), "number"))
      .toEqual(["node[F2].linkage.rules[0].trigger.condition.value condition_value_unreachable"]);
  });

  it("stays silent about conditions that still work", () => {
    expect(issuesAfter(showWhen("eq", "5"), "number")).toEqual([]);
    expect(issuesAfter(showWhen("notEmpty"), "number")).toEqual([]);
  });

  it("leaves out problems the form already had", () => {
    expect(issuesAfter({ ...showWhen("eq", "5"), actions: [] }, "number")).toEqual([]);
  });
});
