import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { render, screen } from "../../../../components/test-utils";
import { EditorStoreProvider } from "../../store/editor";
import { ConditionConfig } from "./condition-config";

function renderPanel(readonly = false) {
  render(
    <EditorStoreProvider initialState={{
      readonly,
      nodes: [
        {
          id: "c",
          type: "condition",
          position: { x: 0, y: 0 },
          data: {
            name: "科室判断",
            branches: [
              {
                id: "b1",
                label: "门诊部",
                priority: 1
              },
              {
                id: "b2",
                label: " ",
                priority: 2
              },
              {
                id: "b3",
                label: "默认",
                isDefault: true,
                priority: 99
              }
            ]
          }
        }
      ],
      edges: []
    }}
    >
      <ConditionConfig nodeId="c" />
    </EditorStoreProvider>
  );
}

describe("ConditionConfig", () => {
  it("names the branch and its node in the condition dialog", async () => {
    renderPanel();

    await userEvent.click(screen.getAllByRole("button", { name: "编辑条件" })[0]!);

    expect(screen.getByRole("dialog")).toHaveAccessibleName(/^编辑条件\s*门诊部\s*所属节点：科室判断$/);
  });

  it("goes by the list number for a branch without a name", async () => {
    renderPanel();

    await userEvent.click(screen.getAllByRole("button", { name: "编辑条件" })[1]!);

    expect(screen.getByRole("dialog")).toHaveAccessibleName(/^编辑条件\s*分支 2\s*所属节点：科室判断$/);
  });

  it("lets a readonly viewer open the conditions without editing them", async () => {
    renderPanel(true);

    await userEvent.click(screen.getAllByRole("button", { name: "查看条件" })[0]!);

    expect(screen.getByRole("dialog")).toHaveAccessibleName(/^查看条件\s*门诊部\s*所属节点：科室判断$/);
    expect(screen.getByRole("button", { name: /关\s*闭/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /确\s*定/ })).not.toBeInTheDocument();
  });
});
