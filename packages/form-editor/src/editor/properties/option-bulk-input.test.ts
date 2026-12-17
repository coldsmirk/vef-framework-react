import {
  parseBulkOptionJson,
  parseBulkOptionLines,
  parseIndentedOptionLines,
  readBulkOptions
} from "./option-bulk-input";

const NO_TAKEN_VALUES: ReadonlySet<string> = new Set();

describe("parseBulkOptionLines", () => {
  it("parses trimmed non-blank lines into unique item_N options", () => {
    expect(parseBulkOptionLines("  虚构手术（8分） \n\n非卫生技术人员（10分）\r\n  ")).toEqual([
      { label: "虚构手术（8分）", value: "item_1" },
      { label: "非卫生技术人员（10分）", value: "item_2" }
    ]);
  });

  it("skips existing values when generating sequential item keys", () => {
    expect(parseBulkOptionLines("新条款A\n新条款B", new Set(["item_1", "item_3"]))).toEqual([
      { label: "新条款A", value: "item_2" },
      { label: "新条款B", value: "item_4" }
    ]);
  });
});

describe("parseIndentedOptionLines", () => {
  it("parses indented lines (spaces and tabs) into nested FieldOption trees with unique values", () => {
    const tree = parseIndentedOptionLines(
      "华东\n  浙江省\n    杭州市\n\t\t宁波市\n  上海市\n\n华北",
      new Set(["item_1"])
    );

    expect(tree).toEqual([
      {
        label: "华东",
        value: "item_2",
        children: [
          {
            label: "浙江省",
            value: "item_3",
            children: [
              { label: "杭州市", value: "item_4" },
              { label: "宁波市", value: "item_5" }
            ]
          },
          { label: "上海市", value: "item_6" }
        ]
      },
      { label: "华北", value: "item_7" }
    ]);
  });
});

describe("parseBulkOptionJson", () => {
  describe("when the JSON meets the import bar", () => {
    it("reads an array of option objects", () => {
      expect(parseBulkOptionJson(
        "[{\"label\": \"虚构手术\", \"value\": \"surgery\", \"description\": \"扣 8 分\"}, {\"label\": \"常规项\", \"value\": 12}]",
        { allowChildren: false, takenValues: NO_TAKEN_VALUES }
      )).toEqual({
        ok: true,
        options: [
          {
            label: "虚构手术",
            value: "surgery",
            description: "扣 8 分"
          },
          { label: "常规项", value: 12 }
        ]
      });
    });
  });

  describe("when the JSON cannot be imported", () => {
    it("locates a syntax error by line and column", () => {
      expect(parseBulkOptionJson("[{\"label\": \"甲\",}]", { allowChildren: false, takenValues: NO_TAKEN_VALUES })).toEqual({
        ok: false,
        problems: ["不是有效的 JSON：第 1 行第 16 列附近有误"]
      });
    });

    it("refuses a root that is not an array", () => {
      expect(parseBulkOptionJson("{\"label\": \"甲\", \"value\": \"a\"}", { allowChildren: false, takenValues: NO_TAKEN_VALUES })).toEqual({
        ok: false,
        problems: ["选项列表须为数组，每项是一个选项对象"]
      });
    });

    it("describes every problem of the items in words", () => {
      expect(parseBulkOptionJson(
        "[\"plain\", {\"label\": \"甲\"}, {\"label\": \"乙\", \"value\": \"b\", \"desc\": \"说明\"}]",
        { allowChildren: false, takenValues: NO_TAKEN_VALUES }
      )).toEqual({
        ok: false,
        problems: [
          "第 1 项须为对象，包含 label 和 value",
          "第 2 项缺少 value",
          "第 3 项含有不支持的字段 desc"
        ]
      });
    });
  });
});

describe("readBulkOptions", () => {
  it("reads lines as labels whatever character they open with", () => {
    expect(readBulkOptions("[A] 手术安全核查\n{B} 术前讨论", "lines", { hierarchical: false, takenValues: NO_TAKEN_VALUES })).toEqual({
      ok: true,
      options: [
        { label: "[A] 手术安全核查", value: "item_1" },
        { label: "{B} 术前讨论", value: "item_2" }
      ]
    });
  });

  it("indents lines into a tree where the list nests", () => {
    expect(readBulkOptions("华东\n  上海", "lines", { hierarchical: true, takenValues: NO_TAKEN_VALUES })).toEqual({
      ok: true,
      options: [
        {
          label: "华东",
          value: "item_1",
          children: [{ label: "上海", value: "item_2" }]
        }
      ]
    });
  });

  it("refuses nested JSON items where the list is flat", () => {
    expect(readBulkOptions(
      "[{\"label\": \"华东\", \"value\": \"east\", \"children\": [{\"label\": \"上海\", \"value\": \"sh\"}]}]",
      "json",
      { hierarchical: false, takenValues: NO_TAKEN_VALUES }
    )).toEqual({
      ok: false,
      problems: ["第 1 项带有子项（children），这里只能是单层选项"]
    });
  });

  it("refuses JSON values the joined list already uses", () => {
    expect(readBulkOptions("[{\"label\": \"甲\", \"value\": \"item_1\"}]", "json", {
      hierarchical: false,
      takenValues: new Set(["item_1"])
    })).toEqual({
      ok: false,
      problems: ["第 1 项的 value「item_1」已被现有选项使用"]
    });
  });
});
