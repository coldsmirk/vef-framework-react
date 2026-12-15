import type { CheckboxField } from "../../types";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { FieldCellProvider } from "../../render/parts/field-shell";
import { checkboxFieldDefinition } from "./index";

const baseField: CheckboxField = {
  id: "Field_c",
  type: "checkbox",
  key: "c",
  label: "注明是否急"
};

function getCheckboxComponent(): NonNullable<typeof checkboxFieldDefinition.Component> {
  const { Component } = checkboxFieldDefinition;

  if (!Component) {
    throw new Error("checkbox field is missing a Component");
  }

  return Component;
}

describe("checkbox field", () => {
  it("defines a keyed boolean field in the selection group", () => {
    expect(checkboxFieldDefinition.config).toMatchObject({
      type: "checkbox",
      keyed: true,
      group: "selection"
    });
    expect(checkboxFieldDefinition.config.create()).toEqual({ type: "checkbox", label: "勾选框" });
  });

  it("names the box with the field label and reads its state as 否 when unchecked", () => {
    const Component = getCheckboxComponent();

    render(<Component domId="field-c" field={baseField} value={false} onChange={vi.fn()} />);

    const box = screen.getByRole("checkbox", { name: /注明是否急/ });

    expect(box).not.toBeChecked();
    expect(screen.getByText("否")).toBeInTheDocument();
  });

  it("reads its state as 是 when checked", () => {
    const Component = getCheckboxComponent();

    render(<Component value domId="field-c" field={baseField} onChange={vi.fn()} />);

    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByText("是")).toBeInTheDocument();
  });

  it("shows the caption instead of the state words", () => {
    const Component = getCheckboxComponent();
    const field: CheckboxField = { ...baseField, text: "我已阅读并同意" };

    render(<Component domId="field-c" field={field} value={false} onChange={vi.fn()} />);

    expect(screen.getByText("我已阅读并同意")).toBeInTheDocument();
    expect(screen.queryByText("否")).not.toBeInTheDocument();
  });

  it("emits the checked state", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const Component = getCheckboxComponent();

    render(<Component domId="field-c" field={baseField} value={false} onChange={onChange} />);

    await user.click(screen.getByRole("checkbox"));

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("marks the label required when the box must be checked", () => {
    const Component = getCheckboxComponent();
    const field: CheckboxField = { ...baseField, validate: { required: true } };

    render(<Component domId="field-c" field={field} value={false} onChange={vi.fn()} />);

    expect(screen.getByText("*")).toBeInTheDocument();
  });

  it("shows only an explicit caption inside a table cell", () => {
    const Component = getCheckboxComponent();

    render(
      <FieldCellProvider value={{ labelId: "col-c" }}>
        <span id="col-c">已核实</span>
        <Component domId="field-c" field={baseField} value={false} onChange={vi.fn()} />
      </FieldCellProvider>
    );

    expect(screen.getByRole("checkbox", { name: "已核实" })).toBeInTheDocument();
    expect(screen.queryByText("否")).not.toBeInTheDocument();
  });
});
