import type { CheckboxField } from "../../types";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { MobileCheckbox } from "./checkbox";

const baseField: CheckboxField = {
  id: "Field_c",
  type: "checkbox",
  key: "c",
  label: "知情同意"
};

describe("MobileCheckbox", () => {
  it("names the box with the field label and reads its state", () => {
    render(<MobileCheckbox domId="field-c" field={baseField} value={false} onChange={vi.fn()} />);

    expect(screen.getByRole("checkbox", { name: /知情同意/ })).not.toBeChecked();
    expect(screen.getByText("否")).toBeInTheDocument();
  });

  it("shows the caption instead of the state words", () => {
    const field: CheckboxField = { ...baseField, text: "已告知患者" };

    render(<MobileCheckbox value domId="field-c" field={field} onChange={vi.fn()} />);

    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByText("已告知患者")).toBeInTheDocument();
    expect(screen.queryByText("是")).not.toBeInTheDocument();
  });

  it("emits the checked state", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<MobileCheckbox domId="field-c" field={baseField} value={false} onChange={onChange} />);

    await user.click(screen.getByRole("checkbox"));

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("marks the label required when the box must be checked", () => {
    const field: CheckboxField = { ...baseField, validate: { required: true } };

    render(<MobileCheckbox domId="field-c" field={field} value={false} onChange={vi.fn()} />);

    expect(screen.getByText("*")).toBeInTheDocument();
  });
});
