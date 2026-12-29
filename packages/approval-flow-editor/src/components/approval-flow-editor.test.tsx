import type { FlowDefinition, FormFieldDefinition } from "../types";

import { render, waitFor } from "@testing-library/react";
import { ConfigProvider } from "@vef-framework-react/components";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { ApprovalFlowEditor } from "./approval-flow-editor";

const PHONE: FormFieldDefinition = {
  id: "F1",
  key: "phone",
  kind: "input",
  label: "电话"
};
const NAME: FormFieldDefinition = {
  id: "F2",
  key: "name",
  kind: "input",
  label: "姓名"
};

const DEFINITION: FlowDefinition = {
  nodes: [
    {
      id: "start",
      kind: "start",
      position: { x: 0, y: 0 },
      data: { name: "开始" }
    },
    {
      id: "a1",
      kind: "approval",
      position: { x: 200, y: 0 },
      data: { name: "审批", fieldPermissions: { phone: "required", name: "hidden" } }
    },
    {
      id: "end",
      kind: "end",
      position: { x: 400, y: 0 },
      data: { name: "结束" }
    }
  ],
  edges: [
    {
      id: "e1",
      source: "start",
      target: "a1"
    },
    {
      id: "e2",
      source: "a1",
      target: "end"
    }
  ]
};

function permissionsOf(definition: FlowDefinition | undefined): unknown {
  return definition?.nodes.find(node => node.id === "a1")?.data?.fieldPermissions;
}

function setup(formFields: FormFieldDefinition[] | undefined) {
  const onChange = vi.fn<(definition: FlowDefinition) => void>();
  const editor = (fields: FormFieldDefinition[] | undefined, value = DEFINITION) => (
    <ConfigProvider>
      <ApprovalFlowEditor plugins={{ formFields: fields }} value={value} onChange={onChange} />
    </ConfigProvider>
  );
  const { rerender } = render(editor(formFields));

  return {
    onChange,
    show: (fields: FormFieldDefinition[] | undefined, value?: FlowDefinition) => rerender(editor(fields, value)),
    emitted: () => permissionsOf(onChange.mock.lastCall?.[0])
  };
}

describe("ApprovalFlowEditor and the form's fields", () => {
  beforeAll(() => {
    vi.stubGlobal("ResizeObserver", class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    });
  });

  it("leaves a deleted field's permission out and restores it with the field", async () => {
    const {
      onChange,
      show,
      emitted
    } = setup([PHONE, NAME]);

    expect(onChange).not.toHaveBeenCalled();

    show([NAME]);
    await waitFor(() => expect(emitted()).toEqual({ name: "hidden" }));

    show([PHONE, NAME]);
    await waitFor(() => expect(emitted()).toEqual({ phone: "required", name: "hidden" }));
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("keeps the permission of a field whose key was edited", async () => {
    const {
      onChange,
      show,
      emitted
    } = setup([PHONE, NAME]);

    show([{ ...PHONE, key: "mobile" }, NAME]);

    await waitFor(() => expect(emitted()).toEqual({ mobile: "required", name: "hidden" }));
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("stays silent when a form change touches no reference, and while the form is unknown", () => {
    const { onChange, show } = setup(undefined);

    show([PHONE, NAME]);
    show([
      PHONE,
      NAME,
      {
        ...NAME,
        id: "F3",
        key: "remark"
      }
    ]);
    show(undefined);

    expect(onChange).not.toHaveBeenCalled();
  });

  it("cleans a definition loaded with permissions of fields the form does not have", async () => {
    const {
      onChange,
      show,
      emitted
    } = setup([NAME]);

    await waitFor(() => expect(emitted()).toEqual({ name: "hidden" }));

    show([NAME], structuredClone(DEFINITION));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));
    expect(emitted()).toEqual({ name: "hidden" });
  });
});
