import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";

import { render, screen, within } from "../../../../components/test-utils";
import { EditorStoreProvider } from "../../store/editor";
import { HandleNodeConfig } from "./handle-node-config";

it("passes by default when nobody can handle, and never offers to reject", async () => {
  render(
    <EditorStoreProvider initialState={{
      readonly: false,
      nodes: [
        {
          id: "h",
          type: "handle",
          position: { x: 0, y: 0 },
          data: {}
        }
      ],
      edges: []
    }}
    >
      <HandleNodeConfig nodeId="h" />
    </EditorStoreProvider>
  );
  const field = screen.getByText("无办理人时").parentElement!;

  expect(field).toHaveTextContent("自动通过");

  await userEvent.click(within(field).getByRole("combobox"));

  expect(Array.from(document.querySelectorAll(".vef-select-item-option"), option => option.textContent))
    .toEqual(["自动通过", "转交管理员", "转交上级主管", "转交发起人", "转交指定人员"]);
});
