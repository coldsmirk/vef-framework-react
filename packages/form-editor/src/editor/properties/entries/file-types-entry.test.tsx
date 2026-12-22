import type { FormSchema, UploadField } from "../../../types";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { uploadFieldDefinition } from "../../../components/upload-field";
import { FileTypesEntry } from "./file-types-entry";

const SCHEMA: FormSchema = {
  id: "Form_1",
  version: 2,
  presentations: { pc: { children: [] } }
};

function renderEntry(accept?: string): ReturnType<typeof vi.fn> {
  const entry = uploadFieldDefinition.properties.flatMap(group => group.entries).find(candidate => candidate.id === "accept");

  if (entry === undefined) {
    throw new TypeError("accept entry not found");
  }

  const field: UploadField = {
    id: "F1",
    type: "upload",
    key: "file",
    accept
  };
  const onChange = vi.fn();

  render(<FileTypesEntry entry={entry} field={field} schema={SCHEMA} onChange={onChange} />);

  return onChange;
}

describe("FileTypesEntry", () => {
  it("names the kinds of files instead of showing the attribute", () => {
    renderEntry("image/*,.doc,.docx");

    expect(screen.getByText("图片")).toBeInTheDocument();
    expect(screen.getByText("Word 文档")).toBeInTheDocument();
    expect(screen.queryByText("image/*")).not.toBeInTheDocument();
  });

  it("reads as 不限制 when nothing is picked", () => {
    renderEntry();

    expect(screen.getByText("不限制")).toBeInTheDocument();
  });

  it("adds a picked kind to the ones already there", async () => {
    const user = userEvent.setup();
    const onChange = renderEntry("image/*");

    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByText("PDF"));

    expect(onChange).toHaveBeenLastCalledWith("image/*,.pdf");
  });

  it("takes a typed extension the list does not have", async () => {
    const user = userEvent.setup();
    const onChange = renderEntry();

    await user.type(screen.getByRole("combobox"), "dwg,");

    expect(onChange).toHaveBeenLastCalledWith(".dwg");
  });
});
