import type { ReactElement } from "react";

import type { DeviceRegistries } from "../../engine/registry/form-field-registry";
import type { FormEditorStoreApi } from "../../store/form-store";
import type { Block, FormField, FormSchema } from "../../types";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createDefaultRegistry } from "../../engine/registry/defaults";
import { createDefaultMobileRegistry } from "../../engine/registry/defaults-mobile";
import { findField } from "../../engine/schema/walk";
import { RegistryProvider } from "../../store/engine-provider";
import { FormEditorStoreProvider, useFormEditorStore, useFormEditorStoreApi } from "../../store/form-store";
import { confirmDialog, notify } from "../toolbar/notify";
import { FieldTypePicker } from "./field-type-picker";

vi.mock("../toolbar/notify", () => {
  return { confirmDialog: vi.fn(), notify: vi.fn() };
});

const REGISTRIES: DeviceRegistries = { pc: createDefaultRegistry(), mobile: createDefaultMobileRegistry() };

const NAME: FormField = {
  id: "F1",
  type: "textfield",
  key: "name",
  label: "姓名"
};

function Harness({ onReady }: { onReady: (api: FormEditorStoreApi) => void }): ReactElement | null {
  const api = useFormEditorStoreApi();
  const field = useFormEditorStore(state => findField(state.schema.presentations.pc, "F1"));
  const definition = field === undefined ? undefined : REGISTRIES.pc.get(field.type);

  onReady(api);

  return field === undefined || definition === undefined ? null : <FieldTypePicker definition={definition} field={field} />;
}

function renderPicker(pc: Block[], mobile?: Block[]): FormEditorStoreApi {
  const schema: FormSchema = {
    id: "Form_1",
    version: 2,
    presentations: {
      pc: { children: pc },
      ...mobile !== undefined && { mobile: { children: mobile } }
    }
  };
  let api: FormEditorStoreApi | undefined;

  render(
    <RegistryProvider registries={REGISTRIES}>
      <FormEditorStoreProvider initialState={{ schema }}>
        <Harness onReady={ready => { api = ready; }} />
      </FormEditorStoreProvider>
    </RegistryProvider>
  );

  if (api === undefined) {
    throw new TypeError("store not ready");
  }

  return api;
}

async function pick(name: string): Promise<void> {
  const user = userEvent.setup();

  await user.click(screen.getByRole("combobox", { name: "控件类型" }));
  await user.click(await screen.findByText(name));
}

function typeOf(api: FormEditorStoreApi): string | undefined {
  return findField(api.getState().schema.presentations.pc, "F1")?.type;
}

describe("FieldTypePicker", () => {
  beforeEach(() => {
    vi.mocked(confirmDialog).mockReset();
    vi.mocked(notify).mockReset();
  });

  it("shows the control in use and switches it at once when nothing is lost", async () => {
    const api = renderPicker([NAME]);

    expect(screen.getByText("文本框")).toBeInTheDocument();

    await pick("数字");

    expect(confirmDialog).not.toHaveBeenCalled();
    expect(typeOf(api)).toBe("number");
    expect(api.getState().past).toHaveLength(1);
  });

  it("names what is lost and which rules to adjust, and waits for the answer", async () => {
    const api = renderPicker([
      { ...NAME, validate: { required: true, pattern: "^a" } },
      {
        id: "F2",
        type: "textfield",
        key: "note",
        label: "备注",
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "name",
                  operator: "contains",
                  value: "abc"
                }
              },
              actions: [{ type: "show" }]
            }
          ]
        }
      }
    ]);

    await pick("数字");

    const [title, , options] = vi.mocked(confirmDialog).mock.lastCall ?? [];

    expect(title).toBe("更换为「数字」？");
    expect(options?.detail).toBe([
      "「数字」没有这些设置，将被清除：正则校验",
      "1 处联动不适用于「数字」，更换后需要手动调整：备注 · 规则 1",
      "该操作可通过撤销恢复。"
    ].join("\n"));
    expect(typeOf(api)).toBe("textfield");

    options?.onOk();

    expect(typeOf(api)).toBe("number");
  });

  it("says when the other device's copy changed with it", async () => {
    renderPicker([NAME], [{ ...NAME, id: "M1" }]);

    await pick("数字");

    expect(notify).toHaveBeenCalledWith("success", "已更换为「数字」，移动端的同一个字段也一起更换");
  });

  it("only names the control of a block that holds no value", () => {
    renderPicker([
      {
        id: "F1",
        type: "heading",
        text: "标题"
      }
    ]);

    expect(screen.getByText("标题")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});
