import type { EditorPlugins } from "../../plugins";
import type { FieldPermission } from "../../types";

import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";

import { render, screen } from "../../../../components/test-utils";
import { EditorPluginsContext } from "../../plugins";
import { EditorStoreProvider } from "../../store/editor";
import { StartNodeConfig } from "./start-node-config";

const FORM_FIELDS: EditorPlugins["formFields"] = [
  {
    key: "reason",
    kind: "input",
    label: "事由"
  },
  {
    key: "department",
    kind: "input",
    label: "申请科室",
    isLinkageAssigned: true
  }
];

function renderPanel(plugins: EditorPlugins, fieldPermissions?: Record<string, FieldPermission>) {
  return render(
    <EditorPluginsContext value={plugins}>
      <EditorStoreProvider initialState={{
        readonly: false,
        nodes: [
          {
            id: "s",
            type: "start",
            position: { x: 0, y: 0 },
            data: { fieldPermissions }
          }
        ],
        edges: []
      }}
      >
        <StartNodeConfig nodeId="s" />
      </EditorStoreProvider>
    </EditorPluginsContext>
  );
}

it("lets the applicant edit every field until the designer says otherwise", async () => {
  renderPanel({ formFields: FORM_FIELDS });

  expect(screen.getByRole("radio", { name: "事由：可编辑" })).toBeChecked();

  await userEvent.click(screen.getByRole("radio", { name: "事由：隐藏" }));

  expect(screen.getByRole("radio", { name: "事由：隐藏" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "申请科室：可编辑" })).toBeChecked();
});

it("warns that a field linkage fills in is submitted empty once the applicant may not write it", () => {
  renderPanel({ formFields: FORM_FIELDS }, { reason: "visible", department: "visible" });

  expect(screen.getAllByRole("img", { name: /由联动自动赋值/ })).toHaveLength(1);
});

it("offers no permissions on a business flow, which submits through its business page", () => {
  renderPanel({ formFields: FORM_FIELDS, businessKind: "meeting" });

  expect(screen.getByText("节点名称")).toBeInTheDocument();
  expect(screen.queryByText("表单权限")).not.toBeInTheDocument();
});
