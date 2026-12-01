import type { DynamicValue } from "../../types";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { isValidContextReferencePath } from "../../engine/linkage/scope";
import { ContextDynamicValueEditor } from "./context-dynamic-value-editor";

function renderHarness(
  initial: DynamicValue,
  props?: { literalType?: "string" | "number" | "boolean"; onChange?: (next: DynamicValue) => void }
) {
  function Harness() {
    const [value, setValue] = useState<DynamicValue>(initial);

    return (
      <ContextDynamicValueEditor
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

describe("isValidContextReferencePath", () => {
  it("accepts dot-separated paths under the four allowed context roots", () => {
    expect(isValidContextReferencePath("$user.id")).toBe(true);
    expect(isValidContextReferencePath("$applicant.departmentId")).toBe(true);
    expect(isValidContextReferencePath("$globals.org.tenantId")).toBe(true);
    expect(isValidContextReferencePath("$node.key")).toBe(true);
  });

  it("rejects form-local roots, bare roots, empty segments, and spaces", () => {
    expect(isValidContextReferencePath("")).toBe(false);
    expect(isValidContextReferencePath("$user")).toBe(false);
    expect(isValidContextReferencePath("$user.")).toBe(false);
    expect(isValidContextReferencePath("$user..id")).toBe(false);
    expect(isValidContextReferencePath("$user. id")).toBe(false);
    expect(isValidContextReferencePath("$user.id ")).toBe(false);
    expect(isValidContextReferencePath("$user.bad path")).toBe(false);
    expect(isValidContextReferencePath("$applicant.dept.sub name")).toBe(false);
    expect(isValidContextReferencePath("$node.a\tb")).toBe(false);
    expect(isValidContextReferencePath("$globals.a\nb")).toBe(false);
    expect(isValidContextReferencePath("$user.a\u{3000}b")).toBe(false);
    expect(isValidContextReferencePath("$form.deptId")).toBe(false);
    expect(isValidContextReferencePath("$vars.deptId")).toBe(false);
    expect(isValidContextReferencePath("$steps.step1.id")).toBe(false);
    expect(isValidContextReferencePath("deptId")).toBe(false);
  });
});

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

  it("builds context reference paths and updates the prefix when switching roots", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderHarness({ kind: "literal", value: "" }, { onChange });

    await user.click(screen.getByText("引用"));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "reference", path: "" });

    const pathInput = screen.getByLabelText("上下文属性路径");
    await user.type(pathInput, "departmentId");
    expect(onChange).toHaveBeenLastCalledWith({ kind: "reference", path: "$user.departmentId" });

    await user.click(screen.getByRole("combobox", { name: "上下文根" }));
    await user.click(await screen.findByText("$applicant（发起人）"));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "reference", path: "$applicant.departmentId" });
  });

  it("recognizes pasted full context paths without duplicating the root prefix", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderHarness({ kind: "reference", path: "" }, { onChange });

    const pathInput = screen.getByLabelText("上下文属性路径");
    await user.click(pathInput);
    await user.paste("$globals.tenant.code");

    expect(onChange).toHaveBeenLastCalledWith({ kind: "reference", path: "$globals.tenant.code" });
  });

  it("warns when an existing reference path uses a disallowed form-local root", () => {
    renderHarness({ kind: "reference", path: "$form.deptId" });

    expect(screen.getByText("仅支持 $user、$applicant、$globals、$node 开头的上下文路径")).toBeInTheDocument();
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
