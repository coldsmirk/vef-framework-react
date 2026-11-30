import type { ReactElement } from "react";

import type { CodeSetDescriptor, DataSourceApi, FixedRowGroup, FormDataSource } from "../../types";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { dragSortableRow } from "../../../test-utils";
import { CodeSetCatalogProvider } from "../code-set-catalog";
import { DataSourceApisProvider } from "../data-source-apis";
import { FixedRowGroupsEditor } from "./fixed-row-groups-editor";

function makeGroups(): FixedRowGroup[] {
  return [
    {
      value: "basic",
      label: "基础项",
      dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
    },
    {
      value: "safety",
      label: "安全项",
      dataSource: { kind: "codeSet", codeSet: "hosp.safety" }
    },
    {
      value: "extra",
      label: "附加项",
      dataSource: { kind: "static", options: [] }
    }
  ];
}

const NO_DATA_SOURCES: FormDataSource[] = [];
const NO_CODE_SETS: CodeSetDescriptor[] = [];
const NO_APIS: DataSourceApi[] = [];

function Harness({
  apis = NO_APIS,
  codeSets = NO_CODE_SETS,
  dataSources = NO_DATA_SOURCES,
  initial,
  onCommit
}: {
  initial: FixedRowGroup[];
  dataSources?: FormDataSource[];
  codeSets?: CodeSetDescriptor[];
  apis?: DataSourceApi[];
  onCommit?: (next: FixedRowGroup[]) => void;
}): ReactElement {
  const [groups, setGroups] = useState(initial);

  return (
    <CodeSetCatalogProvider codeSets={codeSets}>
      <DataSourceApisProvider apis={apis}>
        <FixedRowGroupsEditor
          dataSources={dataSources}
          groups={groups}
          onChange={next => {
            setGroups(next);
            onCommit?.(next);
          }}
        />
      </DataSourceApisProvider>
    </CodeSetCatalogProvider>
  );
}

describe("FixedRowGroupsEditor", () => {
  it("adds a new group with a unique code and expands it immediately", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();

    render(<Harness initial={[makeGroups()[0]!]} onCommit={onCommit} />);

    // Single group cannot be deleted.
    expect(screen.getByRole("button", { name: "删除分组" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /新增分组/ }));

    expect(onCommit).toHaveBeenCalledTimes(1);
    const next = onCommit.mock.calls[0]?.[0] as FixedRowGroup[];
    expect(next).toHaveLength(2);
    expect(next[1]).toEqual({
      value: "group2",
      label: "分组 2",
      dataSource: { kind: "static", options: [] }
    });
    expect(screen.getAllByRole("textbox", { name: "分组编码" })).toHaveLength(2);
  });

  it("removes a group and disables deletion once one group remains", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();

    render(<Harness initial={makeGroups().slice(0, 2)} onCommit={onCommit} />);

    const deleteButtons = screen.getAllByRole("button", { name: "删除分组" });
    await user.click(deleteButtons[1]!);

    expect(onCommit).toHaveBeenCalledWith([makeGroups()[0]!]);
    expect(screen.getByRole("button", { name: "删除分组" })).toBeDisabled();
  });

  it("reorders groups via sortable drag, including release off the list", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();

    render(<Harness initial={makeGroups()} onCommit={onCommit} />);

    await dragSortableRow({
      handles: screen.getAllByRole("button", { name: "拖动分组排序" }),
      from: 0,
      to: 2,
      releaseOffList: true
    });

    const reordered = onCommit.mock.calls.at(-1)?.[0] as FixedRowGroup[];
    expect(reordered.map(group => group.value)).toEqual(["safety", "extra", "basic"]);

    // The moved first group kept its expanded state on its new card.
    const movedToggle = screen.getByRole("button", { name: /基础项/ });
    expect(movedToggle).toHaveAttribute("aria-expanded", "true");
    await user.click(movedToggle);
    expect(movedToggle).toHaveAttribute("aria-expanded", "false");
  });

  it("trims group codes on commit and rejects blank or duplicate codes without overwriting stored values", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();

    render(<Harness initial={makeGroups().slice(0, 2)} onCommit={onCommit} />);

    const codeInput = screen.getByRole("textbox", { name: "分组编码" });

    // Duplicate (even with leading/trailing spaces) shows warning and does not commit.
    await user.clear(codeInput);
    await user.type(codeInput, "  safety  ");
    expect(screen.getByText("分组编码不能重复")).toBeInTheDocument();
    await user.tab();
    expect(onCommit).not.toHaveBeenCalled();
    expect(codeInput).toHaveValue("basic");

    // Blank shows warning and does not commit.
    await user.clear(codeInput);
    await user.type(codeInput, " ");
    expect(screen.getByText("分组编码不能为空")).toBeInTheDocument();
    await user.tab();
    expect(onCommit).not.toHaveBeenCalled();
    expect(codeInput).toHaveValue("basic");

    // Valid code with surrounding whitespace commits trimmed.
    await user.clear(codeInput);
    await user.type(codeInput, "  core_items  {Enter}");
    expect(onCommit).toHaveBeenCalledTimes(1);
    const committed = onCommit.mock.calls[0]?.[0] as FixedRowGroup[];
    expect(committed[0]?.value).toBe("core_items");
    expect(codeInput).toHaveValue("core_items");
  });

  it("edits a group's label and per-group option source", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();

    render(<Harness initial={[makeGroups()[0]!]} onCommit={onCommit} />);

    const labelInput = screen.getByRole("textbox", { name: "分组名称" });
    await user.clear(labelInput);
    await user.type(labelInput, "基本资质");

    expect((onCommit.mock.calls.at(-1)?.[0] as FixedRowGroup[])[0]?.label).toBe("基本资质");
  });

  it("renders the group name on its own primary line separate from code and catalog dictionary metadata", () => {
    const codeSets: CodeSetDescriptor[] = [
      {
        codeSet: "md.department.level",
        name: "部门级别",
        group: "主数据"
      },
      {
        codeSet: "common.gender",
        name: "通用性别",
        group: "通用"
      }
    ];
    const apis: DataSourceApi[] = [
      {
        resource: "sys/role",
        action: "list",
        label: "角色列表"
      }
    ];
    const dataSources: FormDataSource[] = [
      {
        id: "DS_dept",
        name: "科室清单",
        kind: "static",
        options: [{ label: "内科", value: "internal" }]
      }
    ];
    const groups: FixedRowGroup[] = [
      {
        value: "dept_level_check",
        label: "部门级别检查项",
        dataSource: { kind: "codeSet", codeSet: "md.department.level" }
      },
      {
        value: "unlisted_dict",
        label: "安全字典项",
        dataSource: { kind: "codeSet", codeSet: "hosp.safety" }
      },
      {
        value: "dept_ref",
        label: "科室引用项",
        dataSource: { kind: "ref", dataSourceId: "DS_dept" }
      },
      {
        value: "role_remote",
        label: "角色远程项",
        dataSource: { kind: "remote", request: { resource: "sys/role", action: "list" } }
      }
    ];

    render(
      <Harness
        apis={apis}
        codeSets={codeSets}
        dataSources={dataSources}
        initial={groups}
      />
    );

    const toggle = screen.getByRole("button", { name: /部门级别检查项/ });
    const nameEl = within(toggle).getByText("部门级别检查项");
    const codeEl = within(toggle).getByText("dept_level_check");
    const sourceEl = within(toggle).getByText("字典 · 部门级别");

    const primaryLine = nameEl.closest("[data-group-primary]");
    const metaLine = codeEl.closest("[data-group-meta]");

    expect(primaryLine).not.toBeNull();
    expect(metaLine).not.toBeNull();
    expect(primaryLine).not.toBe(metaLine);
    expect(primaryLine?.contains(codeEl)).toBe(false);
    expect(primaryLine?.contains(sourceEl)).toBe(false);
    expect(metaLine?.contains(sourceEl)).toBe(true);

    // The catalog name replaces the raw key in the header summary.
    expect(screen.queryByText("字典 · md.department.level")).not.toBeInTheDocument();

    // Unlisted code set keys fall back to the raw key; ref and remote show named entries.
    expect(screen.getByText("字典 · hosp.safety")).toBeInTheDocument();
    expect(screen.getByText("数据源 · 科室清单")).toBeInTheDocument();
    expect(screen.getByText("远程 · 角色列表")).toBeInTheDocument();

    // Delete buttons sit as siblings outside each card's expand toggle.
    const deleteButtons = screen.getAllByRole("button", { name: "删除分组" });
    expect(toggle.contains(deleteButtons[0]!)).toBe(false);
  });

  it("warns on an empty group name and marks the collapsed header as unnamed", async () => {
    const user = userEvent.setup();
    const groups: FixedRowGroup[] = [
      {
        value: "basic",
        label: "基础项",
        dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
      },
      {
        value: "group2",
        label: "分组 2",
        dataSource: { kind: "static", options: [] }
      }
    ];

    render(<Harness initial={groups} />);

    const labelInput = screen.getByRole("textbox", { name: "分组名称" });
    expect(labelInput).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("分组名称不能为空")).not.toBeInTheDocument();

    await user.clear(labelInput);

    expect(labelInput).toHaveAttribute("aria-invalid", "true");
    expect(labelInput).toHaveClass("ant-input-status-warning");
    expect(screen.getByText("分组名称不能为空")).toBeInTheDocument();

    // Collapsing the unnamed group leaves a muted "未命名分组" header, distinct
    // from a group actually named "分组 2".
    const unnamedToggle = screen.getByRole("button", { name: /未命名分组/ });
    await user.click(unnamedToggle);
    expect(unnamedToggle).toHaveAttribute("aria-expanded", "false");

    const unnamedTitle = within(unnamedToggle).getByText("未命名分组");
    expect(unnamedTitle).toHaveAttribute("data-unnamed", "true");

    const namedToggle = screen.getByRole("button", { name: /分组 2/ });
    expect(within(namedToggle).getByText("分组 2")).not.toHaveAttribute("data-unnamed");

    // Re-expanding and entering a name clears the warning and unnamed state.
    await user.click(unnamedToggle);
    await user.type(screen.getByRole("textbox", { name: "分组名称" }), "外观检查");
    expect(screen.queryByText("分组名称不能为空")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "分组名称" })).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("未命名分组")).not.toBeInTheDocument();
  });
});
