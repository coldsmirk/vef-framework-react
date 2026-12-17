import type { FieldOption } from "../../types";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { OptionBulkPaste } from "./option-bulk-paste";

interface Setup {
  user: ReturnType<typeof userEvent.setup>;
  onCancel: ReturnType<typeof vi.fn>;
  onImport: ReturnType<typeof vi.fn>;
}

function setup(options: FieldOption[], hierarchical = false): Setup {
  const user = userEvent.setup();
  const onCancel = vi.fn();
  const onImport = vi.fn();

  render(<OptionBulkPaste hierarchical={hierarchical} options={options} onCancel={onCancel} onImport={onImport} />);

  return {
    user,
    onCancel,
    onImport
  };
}

/**
 * Put `text` in the panel, in `format` when one is chosen.
 */
async function paste(user: Setup["user"], text: string, format?: "JSON"): Promise<void> {
  if (format !== undefined) {
    // antd hides the Segmented's radio input behind its label, so click the label.
    await user.click(screen.getByText(format));
  }

  await user.click(screen.getByRole("textbox", { name: "批量粘贴内容" }));
  await user.paste(text);
}

function shownProblems(): Array<string | null> {
  return screen.getAllByRole("listitem").map(item => item.textContent);
}

const EXISTING: FieldOption[] = [{ label: "原项", value: "item_1" }];

describe("OptionBulkPaste", () => {
  describe("actions", () => {
    it("offers 追加 beside 替换全部 when the list has options", () => {
      setup(EXISTING);

      expect(screen.getByRole("button", { name: /追\s*加/ })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "替换全部" })).toBeInTheDocument();
    });

    it("offers 导入 alone for an empty list", () => {
      setup([]);

      expect(screen.getByRole("button", { name: /导\s*入/ })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /追\s*加/ })).not.toBeInTheDocument();
    });

    it("offers no import while the text is blank", async () => {
      const { user } = setup(EXISTING);

      await paste(user, "  \n ");

      expect(screen.getByRole("button", { name: /追\s*加/ })).toBeDisabled();
      expect(screen.getByRole("button", { name: "替换全部" })).toBeDisabled();
    });

    it("hands cancel to the list", async () => {
      const { onCancel, user } = setup(EXISTING);

      await user.click(screen.getByRole("button", { name: /取\s*消/ }));

      expect(onCancel).toHaveBeenCalledOnce();
    });
  });

  describe("when the text is lines", () => {
    it("reads lines by default, keeping a line that opens with a bracket as a line", async () => {
      const { onImport, user } = setup([]);

      await paste(user, "[A] 手术安全核查\n{B} 术前讨论");
      await user.click(screen.getByRole("button", { name: /导\s*入/ }));

      expect(onImport).toHaveBeenCalledExactlyOnceWith([
        { label: "[A] 手术安全核查", value: "item_1" },
        { label: "{B} 术前讨论", value: "item_2" }
      ], "replace");
    });

    it("mints appended values past the ones the list uses", async () => {
      const { onImport, user } = setup(EXISTING);

      await paste(user, "条款甲");
      await user.click(screen.getByRole("button", { name: /追\s*加/ }));

      expect(onImport).toHaveBeenCalledExactlyOnceWith([{ label: "条款甲", value: "item_2" }], "append");
    });
  });

  describe("when the text is JSON", () => {
    it("reads the option objects of the array", async () => {
      const { onImport, user } = setup(EXISTING);

      await paste(user, JSON.stringify([
        {
          label: "虚构手术",
          value: "surgery",
          description: "扣 8 分"
        }
      ]), "JSON");
      await user.click(screen.getByRole("button", { name: /追\s*加/ }));

      expect(onImport).toHaveBeenCalledExactlyOnceWith([
        {
          label: "虚构手术",
          value: "surgery",
          description: "扣 8 分"
        }
      ], "append");
    });

    it("explains the fields the format takes", async () => {
      const { user } = setup(EXISTING);

      await user.click(screen.getByText("JSON"));

      expect(screen.getByText("选项数组，每项含 label 和 value，可选 description、disabled")).toBeInTheDocument();
    });

    it("lets nested items through where the list nests", async () => {
      const { onImport, user } = setup([], true);

      await paste(user, JSON.stringify([
        {
          label: "华东",
          value: "east",
          children: [{ label: "上海", value: "sh" }]
        }
      ]), "JSON");
      await user.click(screen.getByRole("button", { name: /导\s*入/ }));

      expect(onImport).toHaveBeenCalledExactlyOnceWith([
        {
          label: "华东",
          value: "east",
          children: [{ label: "上海", value: "sh" }]
        }
      ], "replace");
    });

    it("lists every problem of an array it cannot import and imports nothing", async () => {
      const { onImport, user } = setup(EXISTING);

      await paste(user, JSON.stringify([
        {
          label: "华东",
          value: "east",
          children: [{ label: "上海", value: "sh" }]
        },
        { label: "重名项", value: "item_1" }
      ]), "JSON");
      await user.click(screen.getByRole("button", { name: /追\s*加/ }));

      expect(shownProblems()).toEqual([
        "第 1 项带有子项（children），这里只能是单层选项",
        "第 2 项的 value「item_1」已被现有选项使用"
      ]);
      expect(screen.getByRole("textbox", { name: "批量粘贴内容" })).toHaveAttribute("aria-invalid", "true");
      expect(onImport).not.toHaveBeenCalled();
    });

    it("lets a paste that replaces the list reuse the values it replaces", async () => {
      const { onImport, user } = setup(EXISTING);

      await paste(user, JSON.stringify([{ label: "新项", value: "item_1" }]), "JSON");
      await user.click(screen.getByRole("button", { name: "替换全部" }));

      expect(onImport).toHaveBeenCalledExactlyOnceWith([{ label: "新项", value: "item_1" }], "replace");
    });
  });

  describe("problems", () => {
    it("clears them once the text is edited", async () => {
      const { user } = setup(EXISTING);

      await paste(user, "[{\"label\": \"甲\"", "JSON");
      await user.click(screen.getByRole("button", { name: "替换全部" }));

      expect(screen.getByRole("alert")).toHaveTextContent("不是有效的 JSON");

      await user.type(screen.getByRole("textbox", { name: "批量粘贴内容" }), "}");

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("clears them when the format changes", async () => {
      const { user } = setup(EXISTING);

      await paste(user, "[{\"label\": \"甲\"", "JSON");
      await user.click(screen.getByRole("button", { name: "替换全部" }));
      await user.click(screen.getByText("逐行"));

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });
});
