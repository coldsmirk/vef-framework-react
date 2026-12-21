import type * as ComponentsModule from "@vef-framework-react/components";
import type { ScrollAreaProps } from "@vef-framework-react/components";
import type { ReactElement } from "react";

import type { FormEditorStoreApi } from "../../store/form-store";
import type { ContainerNode, FormSchema, SubformNode } from "../../types";

import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";

import { createDefaultRegistry } from "../../engine/registry/defaults";
import { RegistryProvider } from "../../store/engine-provider";
import { FormEditorStoreProvider, useFormEditorStore, useFormEditorStoreApi } from "../../store/form-store";
import { ContainerProperties } from "./container-properties";

vi.mock("@vef-framework-react/components", async importOriginal => {
  const actual = await importOriginal<typeof ComponentsModule>();

  return {
    ...actual,
    ScrollArea: ({ children, ...props }: ScrollAreaProps) => (
      <div data-testid="container-properties-scroll-area" {...props}>
        {children}
      </div>
    )
  };
});

const SUBFORM_ID = "Sub_1";

function subformNode(overrides: Partial<SubformNode> = {}): SubformNode {
  return {
    id: SUBFORM_ID,
    type: "subform",
    variant: "stack",
    key: "lines",
    label: "明细",
    template: [],
    ...overrides
  };
}

function makeSchema(subform: SubformNode, mobileSubform?: SubformNode): FormSchema {
  return {
    id: "Form_1",
    version: 2,
    presentations: {
      pc: { children: [subform] },
      ...mobileSubform && { mobile: { children: [mobileSubform] } }
    }
  };
}

interface HarnessProps {
  onReady: (api: FormEditorStoreApi) => void;
}

/**
 * Renders the subform node read live from the store so updateBlock commits
 * round-trip into the controls, as in the real panel.
 */
function Harness({ onReady }: HarnessProps): ReactElement | null {
  const api = useFormEditorStoreApi();
  const node = useFormEditorStore(state => state.schema.presentations.pc.children.find(block => block.id === SUBFORM_ID));

  useEffect(() => {
    onReady(api);
  }, [api, onReady]);

  if (!node || node.type !== "subform") {
    return null;
  }

  return <ContainerProperties node={node} parent={undefined} onClose={vi.fn()} />;
}

function setup(subform: SubformNode, mobileSubform?: SubformNode): FormEditorStoreApi {
  let captured: FormEditorStoreApi | null = null;

  render(
    <FormEditorStoreProvider initialState={{ schema: makeSchema(subform, mobileSubform) }}>
      <RegistryProvider registries={{ pc: createDefaultRegistry(), mobile: createDefaultRegistry() }}>
        <Harness
          onReady={api => {
            captured = api;
          }}
        />
      </RegistryProvider>
    </FormEditorStoreProvider>
  );

  if (!captured) {
    throw new Error("Form store API was not captured");
  }

  return captured;
}

function renderContainer(container: ContainerNode): void {
  const schema: FormSchema = {
    id: "Form_1",
    version: 2,
    presentations: { pc: { children: [container] } }
  };

  render(
    <FormEditorStoreProvider initialState={{ schema }}>
      <RegistryProvider registries={{ pc: createDefaultRegistry(), mobile: createDefaultRegistry() }}>
        <ContainerProperties node={container} parent={undefined} onClose={vi.fn()} />
      </RegistryProvider>
    </FormEditorStoreProvider>
  );
}

function storeSubform(api: FormEditorStoreApi): SubformNode {
  const node = api.getState().schema.presentations.pc.children.find(block => block.id === SUBFORM_ID);

  if (!node || node.type !== "subform") {
    throw new Error("subform node missing from the store schema");
  }

  return node;
}

describe("ContainerProperties", () => {
  it("constrains the panel body to vertical scrolling only", () => {
    setup(subformNode());

    expect(screen.getByTestId("container-properties-scroll-area")).toHaveAttribute("scrollbars", "vertical");
  });

  it("reads container header names from the field registry instead of a parallel table", () => {
    renderContainer({
      id: "Sec_1",
      type: "section",
      variant: "card",
      children: []
    });

    const header = screen.getByText("Sec_1").parentElement as HTMLElement;

    expect(within(header).getByText("卡片")).toBeInTheDocument();
    expect(screen.queryByText("卡片 / 区块")).not.toBeInTheDocument();
  });

  it("names a fixed-row subform without label or key as 矩阵表格", () => {
    renderContainer(subformNode({
      key: "",
      label: "",
      variant: "table",
      rows: {
        mode: "fixed",
        item: { key: "item" },
        rowSource: {
          kind: "single",
          dataSource: { kind: "static", options: [] }
        }
      }
    }));

    const header = screen.getByText(SUBFORM_ID).parentElement as HTMLElement;

    expect(within(header).getByText("矩阵表格")).toBeInTheDocument();
  });

  describe("subform", () => {
    it("renames the binding key on commit", async () => {
      const user = userEvent.setup();
      const api = setup(subformNode());

      const keyInput = screen.getByDisplayValue("lines");
      await user.clear(keyInput);
      await user.type(keyInput, "items");

      // Draft-buffered: nothing is written until the edit is committed.
      expect(storeSubform(api).key).toBe("lines");

      await user.keyboard("{Enter}");

      expect(storeSubform(api).key).toBe("items");
    });

    it("clamps a minimum above the current maximum down to it", async () => {
      const user = userEvent.setup();
      const api = setup(subformNode({ rows: { mode: "dynamic", max: 5 } }));

      const minRowsRow = screen.getByText("最少行数").closest("div") as HTMLElement;
      await user.type(within(minRowsRow).getByRole("spinbutton"), "9");
      await user.tab();

      expect(storeSubform(api).rows).toEqual({
        mode: "dynamic",
        min: 5,
        max: 5
      });
    });

    it("clamps a maximum below the current minimum up to it", async () => {
      const user = userEvent.setup();
      const api = setup(subformNode({ rows: { mode: "dynamic", min: 4 } }));

      const maxRowsRow = screen.getByText("最多行数").closest("div") as HTMLElement;
      await user.type(within(maxRowsRow).getByRole("spinbutton"), "2");
      await user.tab();

      expect(storeSubform(api).rows).toEqual({
        mode: "dynamic",
        min: 4,
        max: 4
      });
    });

    it("switches between dynamic and fixed row modes and avoids template key collisions", async () => {
      const user = userEvent.setup();
      const api = setup(subformNode({
        template: [
          {
            id: "Col_1",
            type: "textfield",
            key: "item",
            label: "已有列"
          }
        ]
      }));

      await user.click(screen.getByText("固定行"));

      expect(storeSubform(api).rows).toMatchObject({
        mode: "fixed",
        item: { key: "item_2", title: "检查项" },
        rowSource: {
          kind: "single",
          dataSource: { kind: "static" }
        }
      });

      expect(screen.getByText("行项目来源")).toBeInTheDocument();
      expect(screen.queryByText("最少行数")).not.toBeInTheDocument();

      await user.click(screen.getByText("动态行"));
      await user.click(await screen.findByRole("button", { name: /切\s*换/ }));

      expect(storeSubform(api).rows).toEqual({ mode: "dynamic", addLabel: "新增一行" });
      expect(screen.getByText("最少行数")).toBeInTheDocument();
    });

    it("shows item column width only for fixed-row table subforms on PC", () => {
      setup(subformNode({
        variant: "table",
        rows: {
          mode: "fixed",
          item: { key: "item", title: "自查内容" },
          rowSource: {
            kind: "single",
            dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
          }
        }
      }));

      expect(screen.getByText("项目列宽 (px)")).toBeInTheDocument();
    });

    it("renders the container linkage section", () => {
      setup(subformNode());

      expect(screen.getByText("联动规则")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /新建联动规则/ })).toBeInTheDocument();
    });

    it("renders the long property body inside the scroll viewport", () => {
      setup(subformNode());

      expect(screen.getByTestId("container-properties-scroll-area")).toHaveTextContent("联动规则");
    });

    it("shows the layout control in PC design mode", () => {
      setup(subformNode());

      expect(screen.getByText("布局")).toBeInTheDocument();
    });

    it("hides the layout control in mobile design mode", () => {
      const api = setup(subformNode());

      act(() => {
        api.getState().setDevice("mobile");
      });

      expect(screen.queryByText("布局")).not.toBeInTheDocument();
    });

    it("keeps the free-layout gap control in mobile design mode", () => {
      const api = setup(subformNode());

      act(() => {
        api.getState().setDevice("mobile");
      });

      expect(screen.getByText("子元素间距")).toBeInTheDocument();
    });

    it("syncs row mode, item.key, and required edits to the mobile twin while leaving item.title device-local", async () => {
      const user = userEvent.setup();
      const pcSubform = subformNode({ variant: "table" });
      const mobileSubform = subformNode({
        id: "M_Sub_1",
        variant: "stack",
        label: "移动端明细"
      });
      const api = setup(pcSubform, mobileSubform);

      // Switch PC from dynamic to fixed -> mobile switches to fixed without copying PC's item.title.
      await user.click(screen.getByText("固定行"));

      const mobileAfterFixed = api.getState().schema.presentations.mobile?.children[0] as SubformNode;
      expect(mobileAfterFixed.variant).toBe("stack");
      expect(mobileAfterFixed.rows).toMatchObject({
        mode: "fixed",
        item: { key: "item" },
        required: true,
        rowSource: { kind: "single", dataSource: { kind: "static" } }
      });
      expect(mobileAfterFixed.rows?.mode === "fixed" ? mobileAfterFixed.rows.item.title : undefined).toBeUndefined();

      // Edit PC item.title (presentation-only) -> mobile layer reference stays untouched.
      const mobileBeforeHeaderEdit = api.getState().schema.presentations.mobile;
      const itemTitleRow = screen.getByText("项目列标题").closest("div") as HTMLElement;
      await user.type(within(itemTitleRow).getByRole("textbox"), "补充");
      expect(api.getState().schema.presentations.mobile).toBe(mobileBeforeHeaderEdit);

      // Edit PC item.key (with surrounding whitespace) -> trimmed & synced to mobile twin.
      const itemKeyRow = screen.getByText("项目字段键").closest("div") as HTMLElement;
      const itemKeyInput = within(itemKeyRow).getByRole("textbox");
      await user.clear(itemKeyInput);
      await user.type(itemKeyInput, "  clause  {Enter}");

      const mobileAfterItemKey = api.getState().schema.presentations.mobile?.children[0] as SubformNode;
      expect(mobileAfterItemKey.rows?.mode === "fixed" ? mobileAfterItemKey.rows.item.key : undefined).toBe("clause");
    });

    it("switches single <-> grouped row sources, confirming only when multiple groups would be discarded", async () => {
      const user = userEvent.setup();
      const api = setup(subformNode({
        variant: "table",
        rows: {
          mode: "fixed",
          item: { key: "item", title: "检查项" },
          rowSource: {
            kind: "single",
            dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
          }
        },
        template: [
          {
            id: "Col_group",
            type: "textfield",
            key: "group",
            label: "已有分组列"
          }
        ]
      }));

      // single -> grouped wraps existing dataSource directly with a collision-free group.key.
      await user.click(screen.getByText("分组"));

      expect(storeSubform(api).rows).toEqual({
        mode: "fixed",
        item: { key: "item", title: "检查项" },
        rowSource: {
          kind: "grouped",
          group: { key: "group_2", display: { kind: "column" } },
          groups: [
            {
              value: "group1",
              label: "分组 1",
              dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
            }
          ]
        }
      });

      // With only 1 group, switching back to 单一数据源 commits directly without confirmation.
      await user.click(screen.getByText("单一数据源"));

      expect(storeSubform(api).rows).toMatchObject({
        mode: "fixed",
        rowSource: {
          kind: "single",
          dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
        }
      });

      // Switch to grouped again, add a second group, then switch back -> confirmation required.
      await user.click(screen.getByText("分组"));
      await user.click(screen.getByRole("button", { name: /新增分组/ }));

      expect(storeSubform(api).rows).toMatchObject({
        mode: "fixed",
        rowSource: {
          kind: "grouped",
          groups: [
            expect.objectContaining({ value: "group1" }),
            expect.objectContaining({ value: "group2" })
          ]
        }
      });

      await user.click(screen.getByText("单一数据源"));
      expect(await screen.findByText(/切换为单一数据源将只保留第一组的配置/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /切\s*换/ }));

      expect(storeSubform(api).rows).toMatchObject({
        mode: "fixed",
        rowSource: {
          kind: "single",
          dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
        }
      });
    });

    it("toggles group column title and width visibility between 合并分组列 and 分组标题行 and trims group.key", async () => {
      const user = userEvent.setup();
      const api = setup(subformNode({
        variant: "table",
        rows: {
          mode: "fixed",
          item: { key: "item" },
          rowSource: {
            kind: "grouped",
            group: { key: "group", display: { kind: "column" } },
            groups: [
              {
                value: "g1",
                label: "第一组",
                dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
              }
            ]
          }
        }
      }));

      expect(screen.getByText("分组列标题")).toBeInTheDocument();
      expect(screen.getByText("分组列宽 (px)")).toBeInTheDocument();

      await user.click(screen.getByText("分组标题行"));
      expect(screen.queryByText("分组列标题")).not.toBeInTheDocument();
      expect(screen.queryByText("分组列宽 (px)")).not.toBeInTheDocument();
      expect(storeSubform(api).rows).toMatchObject({
        mode: "fixed",
        rowSource: { group: { display: { kind: "row" } } }
      });

      await user.click(screen.getByText("合并分组列"));
      expect(screen.getByText("分组列标题")).toBeInTheDocument();

      const groupKeyRow = screen.getByText("分组字段键").closest("div") as HTMLElement;
      const groupKeyInput = within(groupKeyRow).getByRole("textbox");
      await user.clear(groupKeyInput);
      await user.type(groupKeyInput, "  category  {Enter}");

      expect(storeSubform(api).rows).toMatchObject({
        mode: "fixed",
        rowSource: { group: { key: "category" } }
      });
    });
  });
});
