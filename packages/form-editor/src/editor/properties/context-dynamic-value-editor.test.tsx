import type { DynamicValue, LinkageContextSource } from "../../types";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { ContextDynamicValueEditor } from "./context-dynamic-value-editor";

const CONTEXT_SOURCES: LinkageContextSource[] = [
  { key: "$applicant.departmentId", label: "发起人部门 ID" },
  { key: "$globals.organizationId", label: "发起人所属机构" }
];

function renderHarness(
  initial: DynamicValue,
  props?: { literalType?: "string" | "number" | "boolean"; onChange?: (next: DynamicValue) => void }
) {
  function Harness() {
    const [value, setValue] = useState<DynamicValue>(initial);

    return (
      <ContextDynamicValueEditor
        contextSources={CONTEXT_SOURCES}
        literalType={props?.literalType}
        value={value}
        onChange={next => {
          setValue(next);
          props?.onChange?.(next);
        }}
      />
    );
  }

  return render(<Harness />);
}

describe("ContextDynamicValueEditor", () => {
  it("edits a string literal without requiring any FormEditorStore or ReferenceScopeProvider", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderHarness({ kind: "literal", value: "" }, { onChange });

    const input = screen.getByPlaceholderText("默认字面量值");
    await user.type(input, "active");

    expect(onChange).toHaveBeenLastCalledWith({ kind: "literal", value: "active" });
  });

  it("produces native number literals when literalType is number", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderHarness({ kind: "literal", value: 20 }, { literalType: "number", onChange });

    const spinbutton = screen.getByRole("spinbutton");
    await user.clear(spinbutton);
    await user.type(spinbutton, "50");

    expect(onChange).toHaveBeenLastCalledWith({ kind: "literal", value: 50 });
  });

  it("produces native boolean literals when literalType is boolean", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderHarness({ kind: "literal", value: false }, { literalType: "boolean", onChange });

    await user.click(screen.getByText("是"));

    expect(onChange).toHaveBeenLastCalledWith({ kind: "literal", value: true });
  });

  it("offers the declared context properties by name and stores the picked path", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderHarness({ kind: "literal", value: "" }, { onChange });

    await user.click(screen.getByText("引用"));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "reference", path: "" });

    await user.click(screen.getByRole("combobox", { name: "引用数据" }));
    await user.click(await screen.findByText("发起人所属机构"));

    expect(onChange).toHaveBeenLastCalledWith({ kind: "reference", path: "$globals.organizationId" });
  });

  it("keeps a stored path nothing declares, marked as unrecognized", () => {
    renderHarness({ kind: "reference", path: "$user.departmentId" });

    expect(screen.getByText("$user.departmentId（未识别）")).toBeInTheDocument();
  });

  it("switches to expression mode and renders the expression editor", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderHarness({ kind: "literal", value: "" }, { onChange });

    await user.click(screen.getByText("表达式"));

    expect(onChange).toHaveBeenLastCalledWith({ kind: "expression", source: "" });
    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });
});
