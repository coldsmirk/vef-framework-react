import type { OptionImportRules } from "./option-list";

import {
  describeOptionListProblem,
  findOptionListProblems,
  importOptionList,
  optionProblemPath
} from "./option-list";

const FLAT: OptionImportRules = { allowChildren: false, takenValues: new Set() };
const NESTED: OptionImportRules = { allowChildren: true, takenValues: new Set() };

describe("findOptionListProblems", () => {
  describe("when the list fits the FieldOption type", () => {
    it("reports nothing for a nested list of well-formed options", () => {
      expect(findOptionListProblems([
        {
          label: "华东",
          value: "east",
          description: "大区",
          children: [
            {
              label: "上海",
              value: 21,
              disabled: true
            }
          ]
        }
      ])).toEqual([]);
    });

    it("leaves blank labels and undeclared members to the editor", () => {
      expect(findOptionListProblems([
        {
          label: "",
          value: "",
          extra: 1
        }
      ])).toEqual([]);
    });
  });

  describe("when the list does not fit the type", () => {
    it("reports a list that is not an array", () => {
      expect(findOptionListProblems({})).toEqual([{ code: "not_a_list", item: [] }]);
    });

    it("reports an item that is not an object", () => {
      expect(findOptionListProblems(["A"])).toEqual([{ code: "not_an_object", item: [0] }]);
    });

    it("reports a missing label and value", () => {
      expect(findOptionListProblems([{}])).toEqual([
        {
          code: "missing",
          item: [0],
          member: "label"
        },
        {
          code: "missing",
          item: [0],
          member: "value"
        }
      ]);
    });

    it("reports each member of the wrong type", () => {
      expect(findOptionListProblems([
        {
          label: 1,
          value: true,
          disabled: "yes",
          description: 2
        }
      ])).toEqual([
        {
          code: "wrong_type",
          item: [0],
          member: "label"
        },
        {
          code: "wrong_type",
          item: [0],
          member: "value"
        },
        {
          code: "wrong_type",
          item: [0],
          member: "disabled"
        },
        {
          code: "wrong_type",
          item: [0],
          member: "description"
        }
      ]);
    });

    it("reports a value that is not a finite number", () => {
      expect(findOptionListProblems([{ label: "A", value: Infinity }])).toEqual([
        {
          code: "wrong_type",
          item: [0],
          member: "value"
        }
      ]);
    });

    it("reports children that are not an array", () => {
      expect(findOptionListProblems([
        {
          label: "A",
          value: "a",
          children: "B"
        }
      ])).toEqual([
        {
          code: "not_a_list",
          item: [0],
          member: "children"
        }
      ]);
    });

    it("locates a problem inside children by its path through the tree", () => {
      expect(findOptionListProblems([
        { label: "A", value: "a" },
        {
          label: "B",
          value: "b",
          children: [{ label: "B1", value: "b1" }, { label: "B2" }]
        }
      ])).toEqual([
        {
          code: "missing",
          item: [1, 1],
          member: "value"
        }
      ]);
    });
  });
});

describe("importOptionList", () => {
  describe("when the list meets the import bar", () => {
    it("normalizes options the way the editor stores them", () => {
      expect(importOptionList([
        {
          label: " 甲 ",
          value: " a ",
          description: " 说明 ",
          disabled: true
        },
        {
          label: "乙",
          value: 0,
          description: " ",
          disabled: false,
          children: []
        }
      ], FLAT)).toEqual({
        ok: true,
        options: [
          {
            label: "甲",
            value: "a",
            description: "说明",
            disabled: true
          },
          { label: "乙", value: 0 }
        ]
      });
    });

    it("keeps nested children where nesting is allowed", () => {
      expect(importOptionList([
        {
          label: "华东",
          value: "east",
          children: [
            {
              label: "上海",
              value: "sh",
              children: []
            }
          ]
        }
      ], NESTED)).toEqual({
        ok: true,
        options: [
          {
            label: "华东",
            value: "east",
            children: [{ label: "上海", value: "sh" }]
          }
        ]
      });
    });
  });

  describe("when the list falls short of the import bar", () => {
    it("refuses an empty list", () => {
      expect(importOptionList([], FLAT)).toEqual({ ok: false, problems: [{ code: "empty_list", item: [] }] });
    });

    it("refuses a blank label and value", () => {
      expect(importOptionList([{ label: " ", value: "\t" }], FLAT)).toEqual({
        ok: false,
        problems: [
          {
            code: "blank",
            item: [0],
            member: "label"
          },
          {
            code: "blank",
            item: [0],
            member: "value"
          }
        ]
      });
    });

    it("refuses a member FieldOption does not declare", () => {
      expect(importOptionList([
        {
          label: "甲",
          value: "a",
          desc: "说明"
        }
      ], FLAT)).toEqual({
        ok: false,
        problems: [
          {
            code: "unknown_member",
            item: [0],
            member: "desc"
          }
        ]
      });
    });

    it("refuses an item with children where nesting is not allowed", () => {
      expect(importOptionList([
        {
          label: "华东",
          value: "east",
          children: [{ label: "上海", value: "sh" }]
        }
      ], FLAT)).toEqual({
        ok: false,
        problems: [
          {
            code: "nesting_not_allowed",
            item: [0],
            member: "children"
          }
        ]
      });
    });

    it("refuses a value repeated anywhere in the tree, compared as a string", () => {
      expect(importOptionList([
        {
          label: "甲",
          value: 1,
          children: [{ label: "乙", value: "1" }]
        }
      ], NESTED)).toEqual({
        ok: false,
        problems: [
          {
            code: "repeated_value",
            item: [0, 0],
            member: "value",
            value: "1",
            firstItem: [0]
          }
        ]
      });
    });

    it("refuses a value the list it joins already uses", () => {
      expect(importOptionList([{ label: "甲", value: "item_1" }], { ...FLAT, takenValues: new Set(["item_1"]) })).toEqual({
        ok: false,
        problems: [
          {
            code: "taken_value",
            item: [0],
            member: "value",
            value: "item_1"
          }
        ]
      });
    });
  });
});

describe("optionProblemPath", () => {
  it("writes a nested member in the schema validator's notation", () => {
    expect(optionProblemPath("dataSource.options", {
      code: "missing",
      item: [1, 0],
      member: "label"
    }))
      .toBe("dataSource.options[1].children[0].label");
  });

  it("writes the root list as the base path itself", () => {
    expect(optionProblemPath("dataSource.options", { code: "not_a_list", item: [] })).toBe("dataSource.options");
  });
});

describe("describeOptionListProblem", () => {
  it("names a nested item by its place in the tree", () => {
    expect(describeOptionListProblem({
      code: "blank",
      item: [1, 0],
      member: "label"
    }))
      .toBe("第 2 项 › 第 1 个子项的 label 不能为空");
  });

  it("names the item a repeated value first appeared on", () => {
    expect(describeOptionListProblem({
      code: "repeated_value",
      item: [2],
      member: "value",
      value: "a",
      firstItem: [0]
    }))
      .toBe("第 3 项的 value「a」与第 1 项重复");
  });

  it("says what type a member must have", () => {
    expect(describeOptionListProblem({
      code: "wrong_type",
      item: [0],
      member: "value"
    }))
      .toBe("第 1 项的 value 须为文字或数字");
  });
});
