import type { ApprovalNodeData } from "../../types";

import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";

import { render, screen, within } from "../../../../components/test-utils";
import { EditorPluginsContext } from "../../plugins";
import { EditorStoreProvider } from "../../store/editor";
import { ApprovalNodeConfig } from "./approval-node-config";

function panel(businessKind?: string, data: ApprovalNodeData = {}) {
  return (
    <EditorPluginsContext value={{ businessKind }}>
      <EditorStoreProvider initialState={{
        readonly: false,
        nodes: [
          {
            id: "a",
            type: "approval",
            position: { x: 0, y: 0 },
            data
          }
        ],
        edges: []
      }}
      >
        <ApprovalNodeConfig nodeId="a" />
      </EditorStoreProvider>
    </EditorPluginsContext>
  );
}

it("offers form rollback behavior only on ordinary flows", () => {
  const view = render(panel());
  expect(screen.getByText("回退数据策略")).toBeVisible();
  view.rerender(panel("meeting"));
  expect(screen.queryByText("回退数据策略")).not.toBeInTheDocument();
  expect(screen.getByText("允许回退")).toBeVisible();
});

it("searches the rollback targets by node name", async () => {
  const position = { x: 0, y: 0 };
  const names = ["科室审核", "护理部审核", "院长审批", "人事备案", "财务复核"];

  render(
    <EditorStoreProvider initialState={{
      readonly: false,
      nodes: [
        ...names.map((name, index) => {
          return {
            id: `n${index}`,
            type: "approval" as const,
            position,
            data: { name }
          };
        }),
        {
          id: "a",
          type: "approval",
          position,
          data: { isRollbackAllowed: true, rollbackType: "specified" }
        }
      ],
      edges: []
    }}
    >
      <ApprovalNodeConfig nodeId="a" />
    </EditorStoreProvider>
  );

  await userEvent.type(screen.getByRole("combobox", { name: "回退目标节点" }), "审核");

  expect(Array.from(document.querySelectorAll(".vef-select-item-option"), option => option.textContent))
    .toEqual(["科室审核", "护理部审核"]);
});

it("rejects by default when nobody can approve", async () => {
  render(panel());
  const field = screen.getByText("无审批人时").parentElement!;

  expect(field).toHaveTextContent("自动拒绝");

  await userEvent.click(within(field).getByRole("combobox"));

  expect(Array.from(document.querySelectorAll(".vef-select-item-option"), option => option.textContent))
    .toEqual(["自动通过", "自动拒绝", "转交管理员", "转交上级主管", "转交发起人", "转交指定人员"]);
});

async function pick(field: HTMLElement, option: string) {
  await userEvent.click(field);
  await userEvent.click(await screen.findByText(option, { selector: ".vef-select-item-option-content" }));
}

it("asks when to reject wherever the pass rule leaves it open", async () => {
  render(panel(undefined, { approvalMethod: "parallel" }));
  expect(screen.queryByText("拒绝规则")).not.toBeInTheDocument();

  await pick(within(screen.getByText("通过规则").parentElement!).getByRole("combobox"), "任一人通过");
  const field = screen.getByText("拒绝规则").parentElement!;
  expect(field).toHaveTextContent("无法满足通过规则时拒绝");
  expect(screen.getByText(/有人拒绝后仍等其他人处理/)).toBeVisible();

  await pick(screen.getByRole("combobox", { name: "拒绝规则" }), "任一人拒绝就拒绝");
  expect(screen.queryByText(/有人拒绝后仍等其他人处理/)).not.toBeInTheDocument();
});
