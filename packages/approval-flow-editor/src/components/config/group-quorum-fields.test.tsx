import type { GroupQuorum } from "../../types";

import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { render, screen } from "../../../../components/test-utils";
import { EditorPluginsContext } from "../../plugins";
import { GroupQuorumFields } from "./group-quorum-fields";

function renderFields(initial?: GroupQuorum, groupings?: Array<{ kind: string; label: string; selection: "none" }>) {
  const onChange = vi.fn<(value: GroupQuorum | undefined) => void>();

  function Host() {
    const [value, setValue] = useState(initial);

    return (
      <GroupQuorumFields
        value={value}
        onChange={next => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }

  render(
    <EditorPluginsContext value={{ groupings }}>
      <Host />
    </EditorPluginsContext>
  );

  return onChange;
}

async function pick(field: string, option: string) {
  await userEvent.click(screen.getByRole("combobox", { name: field }));
  await userEvent.click(await screen.findByText(option, { selector: ".vef-select-item-option-content" }));
}

describe("GroupQuorumFields", () => {
  it("asks for two different departments to start with", async () => {
    const onChange = renderFields();
    expect(screen.queryByRole("combobox", { name: "来源要求" })).not.toBeInTheDocument();

    await pick("同意人员来源", "按部门");

    expect(onChange).toHaveBeenLastCalledWith({
      groupBy: "department",
      groupRule: "fixed_count",
      groupCount: 2,
      minPerGroup: 1
    });
    expect(screen.getByText(/至少 2 个不同的部门有人同意，并满足通过规则/)).toBeVisible();
  });

  it("asks every assignee rule to agree to start with", async () => {
    const onChange = renderFields();

    await pick("同意人员来源", "按审批人配置");

    expect(onChange.mock.lastCall?.[0]).toMatchObject({ groupBy: "assignee_rule", groupRule: "all" });
    expect(screen.queryByRole("spinbutton", { name: "审批人配置数量" })).not.toBeInTheDocument();
  });

  it("edits the thresholds", async () => {
    const onChange = renderFields({
      groupBy: "department",
      groupRule: "fixed_count",
      groupCount: 2,
      minPerGroup: 1
    });

    await userEvent.type(screen.getByRole("spinbutton", { name: "部门数量" }), "3", { initialSelectionStart: 0, initialSelectionEnd: 1 });
    expect(onChange.mock.lastCall?.[0]).toMatchObject({ groupCount: 3 });

    await pick("来源要求", "每个部门");
    expect(onChange.mock.lastCall?.[0]).toMatchObject({ groupRule: "all" });
    expect(screen.queryByRole("spinbutton", { name: "部门数量" })).not.toBeInTheDocument();
  });

  it("offers the application's own groupings and removes the requirement", async () => {
    const onChange = renderFields(undefined, [
      {
        kind: "specialty",
        label: "专业方向",
        selection: "none"
      }
    ]);

    await pick("同意人员来源", "按专业方向");
    expect(onChange.mock.lastCall?.[0]).toMatchObject({ groupBy: "specialty" });

    await pick("同意人员来源", "不限");
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });
});
