import type { ApiRequest, PaginationResult } from "@vef-framework-react/core";

import type {
  FormApiCandidate,
  FormApiEntry,
  FormApiOperationDescription,
  FormApiSaveParams,
  FormApiToggleEnabledParams
} from "../../types";

import userEvent from "@testing-library/user-event";
import { BusinessError, HTTP_CLIENT } from "@vef-framework-react/core";

import { createTestApiClient, render, screen, waitFor, within } from "../../../test-utils";
import { FormApiCatalogPage } from "./index";

interface RecordedRequest {
  data: ApiRequest;
  skipErrorMessage?: boolean;
}

interface FakeBackendState {
  entries: FormApiEntry[];
  candidates: FormApiCandidate[];
  descriptions: Record<string, FormApiOperationDescription>;
  nextError?: Error;
  requests: ApiRequest[];
  requestCalls: RecordedRequest[];
}

function makeFakeBackend(): FakeBackendState {
  return {
    entries: [
      {
        id: "entry-1",
        createdAt: "2026-12-01 08:00:00",
        createdBy: "admin",
        updatedAt: "2026-12-01 08:00:00",
        updatedBy: "admin",
        resource: "md/staff",
        action: "find_options",
        version: "v1",
        label: "职员列表",
        description: "按关键字查询职员选项",
        groupName: "主数据",
        sortOrder: 10,
        mapping: { labelKey: "name", valueKey: "id" },
        params: [
          {
            in: "meta",
            name: "keyword",
            label: "关键字"
          }
        ],
        isEnabled: true,
        status: "ok",
        permission: "md.staff.query"
      },
      {
        id: "entry-2",
        createdAt: "2026-12-01 08:00:00",
        createdBy: "admin",
        updatedAt: "2026-12-01 08:00:00",
        updatedBy: "admin",
        resource: "legacy/item",
        action: "find_all",
        version: "v1",
        label: "已下线接口",
        groupName: "旧系统",
        sortOrder: 20,
        isEnabled: true,
        status: "operation_missing"
      },
      {
        id: "entry-3",
        createdAt: "2026-12-01 08:00:00",
        createdBy: "admin",
        updatedAt: "2026-12-01 08:00:00",
        updatedBy: "admin",
        resource: "md/staff",
        action: "create",
        version: "v1",
        label: "非只读接口",
        groupName: "旧系统",
        sortOrder: 30,
        isEnabled: false,
        status: "not_read_only",
        permission: "md.staff.manage"
      },
      {
        id: "entry-4",
        createdAt: "2026-12-01 08:00:00",
        createdBy: "admin",
        updatedAt: "2026-12-01 08:00:00",
        updatedBy: "admin",
        resource: "md/department",
        action: "find_tree",
        version: "v1",
        label: "部门树",
        groupName: "主数据",
        sortOrder: 40,
        params: [{ in: "meta", name: "obsolete" }],
        isEnabled: true,
        status: "params_stale",
        permission: "md.department.query"
      }
    ],
    candidates: [
      {
        resource: "md/employee",
        action: "find_page",
        version: "v1",
        permission: "md.employee.query",
        resultDeclared: true
      },
      {
        resource: "md/org",
        action: "find_tree",
        version: "v1",
        permission: "md.org.query",
        resultDeclared: true
      },
      {
        resource: "sys/custom",
        action: "raw_query",
        version: "v1",
        permission: "sys.custom.query",
        resultDeclared: false
      }
    ],
    descriptions: {
      "md/staff.find_options": {
        resource: "md/staff",
        action: "find_options",
        version: "v1",
        kind: "rpc",
        readOnly: true,
        permission: "md.staff.query",
        params: [],
        meta: [
          {
            in: "meta",
            name: "keyword",
            title: "关键字",
            required: false,
            type: "string"
          }
        ],
        fields: [
          { path: "id", label: "主键" },
          { path: "name", label: "姓名" }
        ],
        arrayFields: [],
        resultDeclared: true
      },
      "md/employee.find_page": {
        resource: "md/employee",
        action: "find_page",
        version: "v1",
        kind: "rpc",
        readOnly: true,
        permission: "md.employee.query",
        params: [
          {
            in: "params",
            name: "tenantId",
            title: "租户 ID",
            required: true,
            type: "string"
          }
        ],
        meta: [
          {
            in: "meta",
            name: "deptId",
            title: "所属部门",
            required: false,
            type: "string"
          },
          {
            in: "meta",
            name: "keyword",
            title: "关键字",
            required: false,
            type: "string"
          }
        ],
        fields: [
          { path: "id", label: "员工 ID" },
          { path: "name", label: "员工姓名" },
          { path: "dept.name", label: "部门名称" }
        ],
        arrayFields: [],
        resultDeclared: true
      },
      "md/org.find_tree": {
        resource: "md/org",
        action: "find_tree",
        version: "v1",
        kind: "rpc",
        readOnly: true,
        permission: "md.org.query",
        params: [],
        meta: [],
        fields: [
          { path: "id", label: "组织 ID" },
          { path: "name", label: "组织名称" }
        ],
        arrayFields: [{ path: "children", label: "下级组织" }],
        resultDeclared: true
      },
      "sys/custom.raw_query": {
        resource: "sys/custom",
        action: "raw_query",
        version: "v1",
        kind: "rpc",
        readOnly: true,
        permission: "sys.custom.query",
        params: [],
        meta: [],
        paramsOpen: true,
        fields: [],
        arrayFields: [],
        resultDeclared: false
      }
    },
    requests: [],
    requestCalls: []
  };
}

function setupPage(options?: { canManage?: boolean; state?: FakeBackendState }) {
  const state = options?.state ?? makeFakeBackend();
  const canManage = options?.canManage ?? true;
  const showErrorMessage = vi.fn();
  const apiClient = createTestApiClient({ showErrorMessage });

  vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
    .mockImplementation((_url, reqOptions) => {
      const call = reqOptions as RecordedRequest;
      const req = call.data;
      state.requests.push(req);
      state.requestCalls.push(call);

      if (req.resource !== "sys/form_api") {
        return Promise.resolve({ data: null });
      }

      const fail = (err: Error) => {
        if (call.skipErrorMessage !== true) {
          showErrorMessage(err.message);
        }

        return Promise.reject(err);
      };

      switch (req.action) {
        case "find_page": {
          const meta = (req.meta ?? {}) as { keyword?: string; groupName?: string; isEnabled?: boolean; page?: number; size?: number };
          let rows = [...state.entries];

          if (meta.keyword) {
            const needle = meta.keyword.toLowerCase();
            rows = rows.filter(row => row.label.toLowerCase().includes(needle)
              || row.resource.toLowerCase().includes(needle)
              || row.action.toLowerCase().includes(needle));
          }

          if (meta.groupName) {
            rows = rows.filter(row => row.groupName === meta.groupName);
          }

          if (meta.isEnabled !== undefined) {
            rows = rows.filter(row => row.isEnabled === meta.isEnabled);
          }

          const pageResult: PaginationResult<FormApiEntry> = {
            total: rows.length,
            items: rows
          };
          return Promise.resolve({ data: pageResult });
        }

        case "find_candidates": {
          const meta = (req.meta ?? {}) as { keyword?: string; page?: number; size?: number };
          const needle = (meta.keyword ?? "").toLowerCase();
          const filtered = needle.length > 0
            ? state.candidates.filter(item => `${item.resource}.${item.action}`.toLowerCase().includes(needle))
            : state.candidates;

          return Promise.resolve({
            data: {
              page: meta.page ?? 1,
              size: meta.size ?? 8,
              total: filtered.length,
              items: filtered
            }
          });
        }

        case "describe_operation": {
          const params = req.params as { resource: string; action: string };
          const key = `${params.resource}.${params.action}`;
          const desc = state.descriptions[key];

          if (!desc) {
            return fail(new BusinessError(2900, "接口不存在"));
          }

          return Promise.resolve({ data: desc });
        }

        case "create": {
          if (state.nextError) {
            const err = state.nextError;
            state.nextError = undefined;
            return fail(err);
          }

          const body = req.params as unknown as FormApiSaveParams;
          const created: FormApiEntry = {
            id: `entry-${state.entries.length + 1}`,
            createdAt: "2026-12-01 09:00:00",
            createdBy: "admin",
            updatedAt: "2026-12-01 09:00:00",
            updatedBy: "admin",
            resource: body.resource,
            action: body.action,
            version: body.version ?? "v1",
            label: body.label,
            description: body.description,
            groupName: body.groupName,
            sortOrder: body.sortOrder,
            mapping: body.mapping ?? undefined,
            params: body.params,
            isEnabled: body.isEnabled ?? true,
            status: "ok",
            permission: state.descriptions[`${body.resource}.${body.action}`]?.permission
          };
          state.entries.push(created);
          return Promise.resolve({ data: { id: created.id } });
        }

        case "update": {
          if (state.nextError) {
            const err = state.nextError;
            state.nextError = undefined;
            return fail(err);
          }

          const body = req.params as unknown as FormApiSaveParams;
          state.entries = state.entries.map(row => row.id === body.id
            ? {
                ...row,
                resource: body.resource,
                action: body.action,
                version: body.version ?? "v1",
                label: body.label,
                description: body.description,
                groupName: body.groupName,
                sortOrder: body.sortOrder,
                mapping: body.mapping ?? undefined,
                params: body.params,
                isEnabled: body.isEnabled ?? row.isEnabled
              }
            : row);
          return Promise.resolve({ data: null });
        }

        case "toggle_enabled": {
          const body = req.params as unknown as FormApiToggleEnabledParams;
          const target = state.entries.find(row => row.id === body.id);

          if (!target) {
            return fail(new BusinessError(2001, "记录不存在"));
          }

          if (body.isEnabled && target.status === "operation_missing") {
            return fail(new BusinessError(2900, "接口不存在"));
          }

          if (body.isEnabled && target.status === "not_read_only") {
            return fail(new BusinessError(2902, "接口未声明只读，不能加入表单接口目录"));
          }

          state.entries = state.entries.map(row => row.id === body.id
            ? { ...row, isEnabled: body.isEnabled }
            : row);
          return Promise.resolve({ data: null });
        }

        case "delete": {
          const { id } = req.params as { id: string };
          state.entries = state.entries.filter(row => row.id !== id);
          return Promise.resolve({ data: null });
        }

        default: {
          return Promise.resolve({ data: [] });
        }
      }
    });

  render(<FormApiCatalogPage />, {
    apiClient,
    appContext: {
      hasPermission: token => token === "sys.form_api.manage" ? canManage : true
    }
  });

  return {
    apiClient,
    showErrorMessage,
    state
  };
}

describe("FormApiCatalogPage", () => {
  afterEach(() => vi.restoreAllMocks());

  it("renders all four drift statuses and hides management controls without manage permission", async () => {
    setupPage({ canManage: false });

    expect(await screen.findByText("职员列表")).toBeInTheDocument();
    expect(screen.getByText("正常")).toBeInTheDocument();
    expect(screen.getByText("接口缺失")).toBeInTheDocument();
    expect(screen.getByText("非只读")).toBeInTheDocument();
    expect(screen.getByText("参数过期")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /新增接口/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /编\s*辑/ })).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "启用 职员列表" })).toBeDisabled();
  });

  it("sends keyword, groupName, and isEnabled filters in find_page meta", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");

    await user.type(screen.getByLabelText("关键字筛选"), "staff");
    await user.type(screen.getByLabelText("分组筛选"), "主数据");
    await user.click(screen.getByRole("combobox", { name: "启用状态筛选" }));
    await user.click(await screen.findByText("已启用"));

    await waitFor(() => {
      const lastFindPage = state.requests.findLast(req => req.action === "find_page");
      expect(lastFindPage?.meta).toEqual(expect.objectContaining({
        keyword: "staff",
        groupName: "主数据",
        isEnabled: true
      }));
    });
  });

  it("toggles entry enablement inline via toggle_enabled", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    const toggle = await screen.findByRole("switch", { name: "启用 职员列表" });
    await user.click(toggle);

    await waitFor(() => {
      const toggleReq = state.requests.find(req => req.action === "toggle_enabled");
      expect(toggleReq?.params).toEqual({
        id: "entry-1",
        isEnabled: false
      });
    });
    expect(state.requests.some(req => req.action === "update")).toBe(false);
  });

  it("allows disabling drifted entries and disables re-enabling operation_missing or not_read_only entries", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");

    // Already-disabled not_read_only row cannot be re-enabled from the list switch.
    expect(screen.getByRole("switch", { name: "启用 非只读接口" })).toBeDisabled();

    // Enabled operation_missing row can be disabled, after which its switch locks off.
    const missingToggle = screen.getByRole("switch", { name: "启用 已下线接口" });
    expect(missingToggle).toBeEnabled();
    await user.click(missingToggle);

    await waitFor(() => {
      expect(screen.getByRole("switch", { name: "启用 已下线接口" })).toBeDisabled();
    });
    expect(state.requests.find(req => req.action === "toggle_enabled" && (req.params as { id?: string })?.id === "entry-2")?.params).toEqual({
      id: "entry-2",
      isEnabled: false
    });

    // params_stale row can be disabled and re-enabled because find_catalog still serves it.
    const staleToggle = screen.getByRole("switch", { name: "启用 部门树" });
    await user.click(staleToggle);

    await waitFor(() => {
      expect(screen.getByRole("switch", { name: "启用 部门树" })).not.toBeChecked();
    });
    expect(screen.getByRole("switch", { name: "启用 部门树" })).toBeEnabled();

    await user.click(screen.getByRole("switch", { name: "启用 部门树" }));

    await waitFor(() => {
      expect(screen.getByRole("switch", { name: "启用 部门树" })).toBeChecked();
    });
  });

  it("creates an entry by picking a candidate, configuring params with context default, and picking mapping keys", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");
    await user.click(screen.getByRole("button", { name: /新增接口/ }));

    const drawer = await screen.findByRole("dialog", { name: "新增表单接口" });
    const candidateBtn = await within(drawer).findByRole("button", { name: /md\/employee\.find_page/ });
    await user.click(candidateBtn);

    expect(await within(drawer).findByText("md.employee.query")).toBeInTheDocument();
    expect(within(drawer).getByText("员工姓名")).toBeInTheDocument();

    await user.type(within(drawer).getByLabelText("显示名称"), "员工分页查询");
    await user.type(within(drawer).getByLabelText("分组"), "组织人事");

    await user.click(within(drawer).getByLabelText("选择参数 meta.deptId"));
    await user.click(within(drawer).getByLabelText("选择参数 params.tenantId"));
    await user.click(within(drawer).getByRole("button", { name: "上移参数 tenantId" }));

    const defaultBtns = within(drawer).getAllByRole("button", { name: /设置默认值/ });
    await user.click(defaultBtns[1]!);
    await user.click(within(drawer).getByText("引用"));
    await user.type(within(drawer).getByLabelText("上下文属性路径"), "departmentId");
    await user.click(within(drawer).getByRole("combobox", { name: "上下文根" }));
    await user.click(await screen.findByText("$applicant（发起人）"));

    await user.click(within(drawer).getByRole("combobox", { name: "显示字段" }));
    await user.click(await screen.findByTitle("员工姓名 name"));

    await user.click(within(drawer).getByRole("button", { name: /保\s*存/ }));

    await waitFor(() => {
      const createReq = state.requests.find(req => req.action === "create");
      expect(createReq?.params).toEqual(expect.objectContaining({
        resource: "md/employee",
        action: "find_page",
        version: "v1",
        label: "员工分页查询",
        groupName: "组织人事",
        mapping: { labelKey: "name" },
        params: [
          { in: "params", name: "tenantId" },
          {
            in: "meta",
            name: "deptId",
            defaultValue: { kind: "reference", path: "$applicant.departmentId" }
          }
        ]
      }));
    });
  });

  it("allows manual parameter entry on open channels and free-text mapping when result is undeclared", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");
    await user.click(screen.getByRole("button", { name: /新增接口/ }));

    const drawer = await screen.findByRole("dialog", { name: "新增表单接口" });
    await user.click(await within(drawer).findByRole("button", { name: /sys\/custom\.raw_query/ }));

    expect(await within(drawer).findByText("开放通道（可手动添加任意参数名）")).toBeInTheDocument();

    await user.type(within(drawer).getByLabelText("显示名称"), "通用自定义查询");
    await user.type(within(drawer).getByLabelText("自定义参数名"), "scene");
    await user.click(within(drawer).getByRole("button", { name: /添\s*加/ }));
    await user.type(within(drawer).getByRole("textbox", { name: "显示字段" }), "title");
    await user.type(within(drawer).getByRole("textbox", { name: "子级字段" }), "subItems");
    await user.click(within(drawer).getByRole("button", { name: /保\s*存/ }));

    await waitFor(() => {
      const createReq = state.requests.find(req => req.action === "create");
      expect(createReq?.params).toEqual(expect.objectContaining({
        resource: "sys/custom",
        action: "raw_query",
        mapping: { labelKey: "title", childrenKey: "subItems" },
        params: [{ in: "params", name: "scene" }]
      }));
    });
  });

  it("picks childrenKey from declared arrayFields on tree operations", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");
    await user.click(screen.getByRole("button", { name: /新增接口/ }));

    const drawer = await screen.findByRole("dialog", { name: "新增表单接口" });
    await user.click(await within(drawer).findByRole("button", { name: /md\/org\.find_tree/ }));

    expect(await within(drawer).findByText("推导出的数组字段（只读）")).toBeInTheDocument();
    expect(within(drawer).getByText("下级组织")).toBeInTheDocument();

    await user.type(within(drawer).getByLabelText("显示名称"), "组织树");
    await user.click(within(drawer).getByRole("combobox", { name: "子级字段" }));
    await user.click(await screen.findByTitle("下级组织 children"));
    await user.click(within(drawer).getByRole("button", { name: /保\s*存/ }));

    await waitFor(() => {
      const createReq = state.requests.find(req => req.action === "create");
      expect(createReq?.params).toEqual(expect.objectContaining({
        resource: "md/org",
        action: "find_tree",
        label: "组织树",
        mapping: { childrenKey: "children" }
      }));
    });
  });

  it("blocks submit and shows form validation errors when required endpoint or label is missing", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");
    await user.click(screen.getByRole("button", { name: /新增接口/ }));

    const drawer = await screen.findByRole("dialog", { name: "新增表单接口" });
    await user.click(within(drawer).getByRole("button", { name: /保\s*存/ }));

    expect(await within(drawer).findByText("请先选择一个候选接口")).toBeInTheDocument();
    expect(await within(drawer).findByText("请输入接口显示名称")).toBeInTheDocument();
    expect(state.requests.some(req => req.action === "create")).toBe(false);
  });

  it("blocks submit and shows an inline error when a parameter default expression is blank", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");
    await user.click(screen.getByRole("button", { name: /新增接口/ }));

    const drawer = await screen.findByRole("dialog", { name: "新增表单接口" });
    await user.click(await within(drawer).findByRole("button", { name: /md\/employee\.find_page/ }));
    await user.type(within(drawer).getByLabelText("显示名称"), "员工查询");
    await user.click(within(drawer).getByLabelText("选择参数 meta.keyword"));
    await user.click(within(drawer).getByRole("button", { name: /设置默认值/ }));
    await user.click(within(drawer).getByText("表达式"));
    await user.click(within(drawer).getByRole("button", { name: /保\s*存/ }));

    expect(await within(drawer).findByText("参数 keyword 的默认表达式不能为空")).toBeInTheDocument();
    expect(state.requests.some(req => req.action === "create")).toBe(false);
  });

  it("blocks submit when a context reference default path contains whitespace inside a segment", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");
    await user.click(screen.getByRole("button", { name: /新增接口/ }));

    const drawer = await screen.findByRole("dialog", { name: "新增表单接口" });
    await user.click(await within(drawer).findByRole("button", { name: /md\/employee\.find_page/ }));
    await user.type(within(drawer).getByLabelText("显示名称"), "员工查询");
    await user.click(within(drawer).getByLabelText("选择参数 meta.keyword"));
    await user.click(within(drawer).getByRole("button", { name: /设置默认值/ }));
    await user.click(within(drawer).getByText("引用"));
    await user.type(within(drawer).getByLabelText("上下文属性路径"), "bad path");
    await user.click(within(drawer).getByRole("button", { name: /保\s*存/ }));

    expect(await within(drawer).findByText("参数 keyword 的默认引用路径无效，请使用 $user / $applicant / $globals / $node 开头的属性路径")).toBeInTheDocument();
    expect(state.requests.some(req => req.action === "create")).toBe(false);
  });

  it("resets parameters and mapping when switching to another endpoint during edit", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");
    const editButtons = screen.getAllByRole("button", { name: /编\s*辑/ });
    await user.click(editButtons[0]!);

    const drawer = await screen.findByRole("dialog", { name: "编辑表单接口" });
    expect(await within(drawer).findByText("已开放参数（1，按展示顺序）")).toBeInTheDocument();

    await user.click(within(drawer).getByRole("button", { name: /更换接口/ }));
    await user.click(await within(drawer).findByRole("button", { name: /sys\/custom\.raw_query/ }));

    expect(await within(drawer).findByText("已开放参数（0，按展示顺序）")).toBeInTheDocument();
    expect(within(drawer).getByRole("textbox", { name: "显示字段" })).toHaveValue("");

    await user.click(within(drawer).getByRole("button", { name: /保\s*存/ }));

    await waitFor(() => {
      const updateReq = state.requests.find(req => req.action === "update");
      expect(updateReq?.params).toEqual(expect.objectContaining({
        id: "entry-1",
        resource: "sys/custom",
        action: "raw_query",
        params: [],
        mapping: null
      }));
    });
  });

  it("refreshes the name cell in the table when only description changes", async () => {
    const user = userEvent.setup();
    setupPage();

    await screen.findByText("职员列表");
    const editButtons = screen.getAllByRole("button", { name: /编\s*辑/ });
    await user.click(editButtons[0]!);

    const drawer = await screen.findByRole("dialog", { name: "编辑表单接口" });
    const descInput = within(drawer).getByLabelText("说明");
    await user.clear(descInput);
    await user.type(descInput, "更新后的职员查询说明");
    await user.click(within(drawer).getByRole("button", { name: /保\s*存/ }));

    expect(await screen.findByText("更新后的职员查询说明")).toBeInTheDocument();
  });

  it("delegates backend save errors to global error feedback and keeps the drawer open", async () => {
    const user = userEvent.setup();
    const state = makeFakeBackend();
    state.nextError = new BusinessError(2903, "该接口已存在于表单接口目录中");
    const { showErrorMessage } = setupPage({ state });

    await screen.findByText("职员列表");
    await user.click(screen.getByRole("button", { name: /新增接口/ }));

    const drawer = await screen.findByRole("dialog", { name: "新增表单接口" });
    await user.click(await within(drawer).findByRole("button", { name: /md\/employee\.find_page/ }));
    await user.type(within(drawer).getByLabelText("显示名称"), "重复员工接口");
    await user.click(within(drawer).getByRole("button", { name: /保\s*存/ }));

    await waitFor(() => {
      expect(showErrorMessage).toHaveBeenCalledWith("该接口已存在于表单接口目录中");
    });

    const createCall = state.requestCalls.find(call => call.data.action === "create");
    expect(createCall?.skipErrorMessage).toBeUndefined();
    expect(within(drawer).queryByText("该接口已存在于表单接口目录中")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "新增表单接口" })).toBeInTheDocument();
  });

  it("deletes an entry after confirming the popconfirm", async () => {
    const user = userEvent.setup();
    const { state } = setupPage();

    await screen.findByText("职员列表");
    const deleteButtons = screen.getAllByRole("button", { name: /删\s*除/ });
    await user.click(deleteButtons[0]!);

    const confirmBtn = await screen.findByRole("button", { name: /确\s*定/ });
    await user.click(confirmBtn);

    await waitFor(() => {
      const deleteReq = state.requests.find(req => req.action === "delete");
      expect(deleteReq?.params).toEqual({ id: "entry-1" });
    });
  });
});
