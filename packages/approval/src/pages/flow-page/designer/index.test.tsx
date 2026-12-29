import type * as FlowEditorModule from "@vef-framework-react/approval-flow-editor";
import type { ApiRequest } from "@vef-framework-react/core";
import type * as FormEditorModule from "@vef-framework-react/form-editor";

import type { Flow } from "../../../types";

import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";

import { mockApprovalApi, render, screen, waitFor } from "../../../../test-utils";
import { FlowDesignerDrawer } from "./index";

vi.mock("@vef-framework-react/form-editor", async importOriginal => {
  return {
    ...await importOriginal<typeof FormEditorModule>(),
    FormEditor: () => <div>流程表单编辑器</div>
  };
});
vi.mock("@vef-framework-react/approval-flow-editor", async importOriginal => {
  return {
    ...await importOriginal<typeof FlowEditorModule>(),
    ApprovalFlowEditor: ({ plugins }: FlowEditorModule.ApprovalFlowEditorProps) => <div>{plugins?.formFields === undefined ? "目录尚未加载" : `目录已加载（${plugins.formFields.length}）`}</div>

  };
});

const flow: Flow = {
  id: "f",
  tenantId: "t",
  isShared: false,
  code: "meet",
  name: "会议",
  categoryId: "c",
  adminUserIds: [],
  isAllInitiationAllowed: true,
  instanceTitleTemplate: "会议申请",
  isActive: true,
  currentVersion: 1
};

function renderBusinessDesigner(initialFlow: Flow | undefined) {
  const writes: ApiRequest[] = [];
  const lookups: ApiRequest[] = [];
  const apiClient = mockApprovalApi(req => {
    if (["update", "deploy", "publish_version"].includes(req.action)) {
      writes.push(req);
      return { id: "f" };
    }

    switch (req.action) {
      case "find_flows": {
        lookups.push(req);
        const flows = [
          {
            code: "meet",
            name: "会议共享作废",
            businessKind: "approval.void_request"
          },
          {
            code: "leave",
            name: "年假办理流程",
            businessKind: "leave"
          },
          ...Array.from({ length: 30 }, (_, index) => {
            return {
              code: `void-${index}`,
              name: `其他作废流程 ${index + 1}`,
              businessKind: "approval.void_request"
            };
          }),
          {
            code: "cancel",
            name: "会议作废流程",
            businessKind: "approval.void_request"
          }
        ];
        const {
          keyword,
          businessKind,
          page,
          pageSize
        } = req.params!;
        const matches = flows.filter(item => item.businessKind === businessKind && item.name.includes(String(keyword ?? "")));
        const offset = (Number(page) - 1) * Number(pageSize);
        return { total: matches.length, items: matches.slice(offset, offset + Number(pageSize)) };
      }

      case "find_versions": { return [{ id: "v" }]; }

      case "get_graph": { return {
        version: {
          flowSchema: {
            nodes: [
              { id: "start", kind: "start" },
              {
                id: "a",
                kind: "approval",
                data: {}
              },
              { id: "end", kind: "end" }
            ],
            edges: [
              {
                id: "edge",
                source: "start",
                target: "a"
              },
              {
                id: "edge-2",
                source: "a",
                target: "end"
              }
            ]
          }
        }
      }; }

      case "list_business_kinds": { return [
        {
          kind: "meeting",
          label: "会议预订",
          isVoidable: true,
          flowCode: "meeting_approval",
          binding: {
            tableName: "meeting",
            keyColumns: ["id"],
            statusColumn: "status",
            instanceIdColumn: "approval_id"
          },
          formFields: [
            {
              key: "chair",
              kind: "input",
              label: "主持人",
              sortOrder: 0
            }
          ]
        }
      ]; }

      case "list_kind_options": { return {
        assignees: [],
        ccs: [],
        initiators: [],
        groupings: []
      }; }

      default: { return []; }
    }
  });
  render(<FlowDesignerDrawer open flow={initialFlow} tenantId="t" onClose={vi.fn()} />, { apiClient });
  return { writes, lookups };
}

describe("business kind design", () => {
  afterEach(() => vi.restoreAllMocks());

  it("preserves an unavailable business catalog until the server returns its fields", async () => {
    const catalog = Promise.withResolvers<unknown>();
    const apiClient = mockApprovalApi(({ action }) => {
      if (action === "list_business_kinds") {
        return catalog.promise;
      }

      return action === "list_kind_options"
        ? {
            assignees: [],
            ccs: [],
            initiators: [],
            groupings: []
          }
        : [];
    });
    render(<FlowDesignerDrawer open flow={{ ...flow, businessKind: "meeting" }} tenantId="t" onClose={vi.fn()} />, { apiClient });
    expect(await screen.findByText("目录尚未加载")).toBeInTheDocument();
    expect(screen.queryByText("该业务类型不支持作废。")).not.toBeInTheDocument();
    const next = screen.getByText("下一步").closest("button");
    expect(next).toBeDisabled();
    catalog.resolve([
      {
        kind: "meeting",
        label: "会议预订",
        isVoidable: false,
        formFields: []
      }
    ]);
    expect(await screen.findByText("目录已加载（0）")).toBeInTheDocument();
    expect(screen.getByText("该业务类型不支持作废。")).toBeVisible();
    expect(next).toBeEnabled();
  });

  it("stops loading and explains a failed business catalog beside the picker", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const catalog = Promise.withResolvers<unknown>();
    const apiClient = mockApprovalApi(({ action }) => action === "list_business_kinds" ? catalog.promise : []);
    render(<FlowDesignerDrawer open tenantId="t" onClose={vi.fn()} />, { apiClient });
    await user.click(await screen.findByText("业务流程"));
    const picker = await screen.findByRole("combobox", { name: "业务类型" });
    expect(picker).toHaveAttribute("aria-busy", "true");
    catalog.reject(new Error("目录服务暂不可用"));
    expect(await screen.findByText("业务类型加载失败：目录服务暂不可用")).toBeVisible();
    expect(picker).toHaveAttribute("aria-busy", "false");
  });

  it("checks a form title reference on the form step and allows advancing after correction", async () => {
    const user = userEvent.setup();
    const apiClient = mockApprovalApi(({ action }) => {
      switch (action) {
        case "find_versions": { return [{ id: "v" }]; }

        case "get_graph": { return {
          version: {
            formSchema: {
              version: 2,
              id: "form",
              presentations: {
                pc: {
                  children: [
                    {
                      id: "name",
                      key: "name",
                      label: "名称",
                      type: "textfield"
                    }
                  ]
                }
              }
            }
          }
        }; }

        case "list_kind_options": { return {
          assignees: [],
          ccs: [],
          initiators: [],
          groupings: []
        }; }

        default: { return []; }
      }
    });
    render(<FlowDesignerDrawer open flow={{ ...flow, instanceTitleTemplate: "{{.formData.typo}}" }} tenantId="t" onClose={vi.fn()} />, { apiClient });
    const nextLabel = await screen.findByText("下一步");
    const next = nextLabel.closest("button")!;
    expect(next).toBeEnabled();
    await user.click(next);
    expect(screen.getByText("单据标题引用的字段「typo」不在表单中")).toBeVisible();
    expect(next).toBeDisabled();
    await user.click(screen.getByText("上一步"));
    const title = screen.getByDisplayValue("{{.formData.typo}}");
    await user.clear(title);
    await user.paste("{{.formData.name}}");
    await user.click(next);
    expect(next).toBeEnabled();
    expect(screen.queryByText(/字段「typo」/)).not.toBeInTheDocument();
  });

  it("keeps the selected void flow across searches and resolves its code across pages", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const { lookups } = renderBusinessDesigner({ ...flow, businessKind: "meeting" });
    await user.click(await screen.findByLabelText("审批后作废"));
    const next = screen.getByText("下一步").closest("button")!;
    expect(next).toBeDisabled();
    const picker = screen.getByLabelText("作废申请流程");
    await user.click(picker);
    await user.paste("会议");
    const option = await screen.findByText("会议作废流程");
    expect(screen.queryByText("会议共享作废")).not.toBeInTheDocument();
    expect(screen.queryByText("年假办理流程")).not.toBeInTheDocument();
    await user.click(option);
    await waitFor(() => expect(next).toBeEnabled());
    expect(lookups).toContainEqual(expect.objectContaining({
      params: expect.objectContaining({
        businessKind: "approval.void_request",
        tenantId: "t",
        includeShared: true,
        keyword: "会议"
      })
    }));
    expect(lookups).toContainEqual(expect.objectContaining({ params: expect.objectContaining({ page: 2, businessKind: "approval.void_request" }) }));
    await user.click(picker);
    await user.paste("其他");
    await screen.findByText("其他作废流程 1");
    expect(screen.getByRole("option", { name: "会议作废流程" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Escape}");
  });

  it("takes a single-flow kind's code and shows its declared write-back", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderBusinessDesigner(undefined);
    const code = () => screen.getByPlaceholderText("如 leave-request");
    await user.type(await screen.findByPlaceholderText("如 leave-request"), "typed");
    expect(code()).toHaveValue("typed");
    await user.click(screen.getByText("业务流程"));
    await user.click(screen.getByLabelText("业务类型"));
    await user.click(await screen.findByText("会议预订", { selector: ".vef-select-item-option-content" }));
    expect(code()).toHaveValue("meeting_approval");
    expect(code()).toBeDisabled();
    expect(screen.getByText("由业务类型「会议预订」决定，业务模块按此编码发起审批")).toBeVisible();
    expect(screen.getByText("审批状态回写到业务表 meeting 的 status 列")).toBeVisible();
    expect(screen.getByPlaceholderText("如 请假审批")).toHaveValue("会议预订");
    expect(screen.queryByText("回写审批状态到业务表")).not.toBeInTheDocument();
    await user.click(screen.getByText("表单流程"));
    expect(code()).toHaveValue("");
    expect(code()).toBeEnabled();
    expect(screen.getByPlaceholderText("如 请假审批")).toHaveValue("");
    expect(screen.queryByRole("combobox", { name: "业务类型" })).not.toBeInTheDocument();
  });

  it("keeps an existing flow's type and deploys its catalog without a form", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const { writes } = renderBusinessDesigner({
      ...flow,
      code: "meeting_approval",
      businessKind: "meeting",
      voidPolicy: "approval",
      voidFlowCode: "cancel"
    });
    const nextLabel = await screen.findByText("下一步");
    const next = nextLabel.closest("button")!;
    await waitFor(() => expect(next).toBeEnabled());
    expect(screen.getByRole("radio", { name: "业务流程" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "业务类型" })).toBeDisabled();
    await user.click(next);
    expect(screen.getByText("业务字段目录")).toBeVisible();
    expect(screen.getAllByText("主持人")[0]).toBeVisible();
    expect(screen.queryByText("流程表单编辑器")).not.toBeInTheDocument();
    await user.click(next);
    await user.click(next);
    expect(screen.getByText("业务流程 · 会议预订")).toBeVisible();
    expect(screen.getByText("meeting.status")).toBeVisible();
    await user.click(screen.getByText("部署并发布"));
    await waitFor(() => expect(writes).toHaveLength(3));
    expect(writes[0]?.params).toMatchObject({ voidPolicy: "approval", voidFlowCode: "cancel" });
    expect(writes[0]?.params).not.toHaveProperty("businessKind");
    expect(writes[0]?.params).not.toHaveProperty("businessBinding");
    expect(writes[1]?.params?.formSchema).toBeUndefined();
  });
});

const dueChange = {
  key: "due",
  change: "retyped",
  before: { type: "text" },
  after: { type: "date" },
  isRuleRequired: true
};

/**
 * A form flow with storage tables, answering previews with the given changes.
 */
function renderTableDesigner(changes: unknown[], retired: unknown[] = []) {
  const requests: ApiRequest[] = [];
  const apiClient = mockApprovalApi(req => {
    requests.push(req);

    switch (req.action) {
      case "update":
      case "deploy":
      case "publish_version": { return { id: "f" }; }

      case "find_versions": { return [{ id: "v", status: "published" }]; }

      case "get_graph": { return {
        version: {
          formSchema: {
            version: 2,
            id: "form",
            presentations: {
              pc: {
                children: [
                  {
                    id: "due",
                    key: "due",
                    label: "截止日期",
                    type: "textfield"
                  }
                ]
              }
            }
          },
          formFields: [
            {
              key: "due",
              kind: "input",
              label: "截止日期"
            }
          ],
          flowSchema: {
            nodes: [
              { id: "start", kind: "start" },
              {
                id: "a",
                kind: "approval",
                data: {}
              },
              { id: "end", kind: "end" }
            ],
            edges: [
              {
                id: "e1",
                source: "start",
                target: "a"
              },
              {
                id: "e2",
                source: "a",
                target: "end"
              }
            ]
          }
        },
        formStorage: {
          flowId: "f",
          tableName: "meet",
          versionId: "v",
          isStale: false
        }
      }; }

      case "preview_form_migration": { return {
        baseVersionId: "v",
        changes,
        retired,
        instanceCount: 3,
        failures: []
      }; }

      case "list_kind_options": { return {
        assignees: [],
        ccs: [],
        initiators: [],
        groupings: []
      }; }

      default: { return []; }
    }
  });
  render(<FlowDesignerDrawer open flow={flow} tenantId="t" onClose={vi.fn()} />, { apiClient });

  return {
    actions: () => requests.map(req => req.action).filter(action => ["preview_form_migration", "update", "deploy", "publish_version"].includes(action)),
    request: (action: string) => requests.filter(req => req.action === action)
  };
}

async function goToSubmit(user: ReturnType<typeof userEvent.setup>) {
  const nextLabel = await screen.findByText("下一步");
  const next = nextLabel.closest("button")!;

  await user.click(next);
  // The form step names the tables; the review step, still hidden, repeats them.
  expect(screen.getAllByText("apv_form_meet")[0]).toBeVisible();
  expect(screen.queryByRole("switch", { name: "独立存储表" })).not.toBeInTheDocument();
  await user.click(next);
  await user.click(next);
  await user.click(screen.getByText("部署并发布"));
}

describe("redesigning a flow with storage tables", () => {
  afterEach(() => vi.restoreAllMocks());

  it("deploys without a dialog when only fields are added", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const { actions, request } = renderTableDesigner([
      {
        key: "note",
        change: "added",
        after: { type: "text" },
        isRuleRequired: false
      }
    ]);

    await goToSubmit(user);

    await waitFor(() => expect(actions()).toEqual(["preview_form_migration", "update", "deploy", "publish_version"]));
    expect(screen.queryByText("迁移已有数据")).not.toBeInTheDocument();
    expect(request("preview_form_migration")[0]?.params).toMatchObject({ flowId: "f" });
    expect(request("update")[0]?.params).not.toHaveProperty("formTableName");
    expect(request("deploy")[0]?.params?.formMigration).toEqual({ fields: [] });
  });

  it("asks how a retyped field converts and deploys the confirmed rule after a dry run", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const { actions, request } = renderTableDesigner([dueChange]);

    await goToSubmit(user);

    expect(await screen.findByText("迁移已有数据")).toBeVisible();
    expect(actions()).toEqual(["preview_form_migration"]);
    expect(screen.getByText("还有 1 个字段需要选择转换方式")).toBeVisible();
    const confirm = screen.getByText("确认并保存").closest("button")!;
    expect(confirm).toBeDisabled();

    await user.click(screen.getByLabelText("转换方式"));
    await user.click(await screen.findByText("文本转日期"));
    expect(screen.getByLabelText("日期格式")).toHaveValue("YYYY-MM-DD");
    expect(screen.getByText("规则已修改，请先试运行")).toBeVisible();
    expect(confirm).toBeDisabled();

    await user.click(screen.getByText("试运行"));
    await waitFor(() => expect(confirm).toBeEnabled());
    const rule = { key: "due", expr: "value == nil || value == \"\" ? nil : date(string(value), \"2006-01-02\")" };
    expect(request("preview_form_migration")[1]?.params).toMatchObject({ formMigration: { fields: [rule] } });

    await user.click(confirm);
    await waitFor(() => expect(actions()).toEqual(["preview_form_migration", "preview_form_migration", "update", "deploy", "publish_version"]));
    expect(request("deploy")[0]?.params).toMatchObject({ formMigration: { fields: [rule] } });
  });

  it("keeps a removed field's column unless the user deletes it, and lets columns retired before go too", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const { request } = renderTableDesigner(
      [
        {
          key: "due",
          change: "removed",
          isRuleRequired: false,
          isRetained: true
        },
        {
          key: "note",
          change: "removed",
          isRuleRequired: false,
          isRetained: true
        }
      ],
      [
        {
          key: "owner",
          label: "负责人",
          isTable: false
        },
        {
          key: "costs",
          label: "费用明细",
          isTable: true
        }
      ]
    );

    await goToSubmit(user);

    const drops = await screen.findAllByLabelText("同时删除物理列");
    expect(drops).toHaveLength(2);

    for (const drop of drops) {
      expect(drop).not.toBeChecked();
    }

    expect(screen.queryByText(/无法恢复/)).not.toBeInTheDocument();

    await user.click(drops[1]!);
    await user.click(screen.getByLabelText("费用明细"));
    expect(screen.getByText("发布后将删除 2 个字段在存储表中的列和数据，无法恢复")).toBeVisible();

    await user.click(screen.getByText("确认并保存"));
    await waitFor(() => expect(request("deploy")).toHaveLength(1));
    expect(request("deploy")[0]?.params?.formMigration).toEqual({ fields: [], dropped: ["note", "costs"] });
  });

  it("offers no choice on a column a new field takes over", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderTableDesigner([
      {
        key: "due",
        change: "removed",
        isRuleRequired: false
      },
      {
        key: "Due",
        change: "added",
        after: { type: "text" },
        isRuleRequired: false
      }
    ]);

    await goToSubmit(user);

    expect(await screen.findByText(/与新字段重名/)).toBeVisible();
    expect(screen.queryByLabelText("同时删除物理列")).not.toBeInTheDocument();
  });

  it("writes nothing when the user backs out of the migration", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const { actions } = renderTableDesigner([dueChange]);

    await goToSubmit(user);
    await user.click(await screen.findByText(/^取\s*消$/));

    await waitFor(() => expect(screen.queryByText("迁移已有数据")).not.toBeInTheDocument());
    expect(actions()).toEqual(["preview_form_migration"]);
    expect(screen.getByText("部署并发布").closest("button")).toBeEnabled();
  });
});

function renderCreateDesigner() {
  const apiClient = mockApprovalApi(req => req.action === "list_kind_options"
    ? {
        assignees: [],
        ccs: [],
        initiators: [],
        groupings: []
      }
    : []);
  render(<FlowDesignerDrawer open tenantId="t" onClose={vi.fn()} />, { apiClient });
}

describe("creating a flow with storage tables", () => {
  afterEach(() => vi.restoreAllMocks());

  // Every step's pane is mounted from the start, so the form step's switch is
  // reachable before the wizard gets there.
  it("proposes a table name from the flow code and explains a malformed one", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderCreateDesigner();
    await user.type(await screen.findByPlaceholderText("如 leave-request"), "Leave-Request");

    const toggle = screen.getByRole("switch", { name: "独立存储表", hidden: true });
    expect(toggle).not.toBeChecked();
    expect(screen.queryByLabelText("存储表名")).not.toBeInTheDocument();

    await user.click(toggle);
    const name = screen.getByLabelText("存储表名");
    expect(name).toHaveValue("leave_request");
    expect(screen.getByText("13 / 32")).toBeInTheDocument();
    expect(screen.getByText(/表名最长 32 个字符，数据库允许的其余长度留给明细表的表名。/)).toBeInTheDocument();

    await user.type(name, "__v2");
    // Beside the input it concerns, and in the footer once the step is reached.
    expect(screen.getByText(/存储表名只能使用小写字母、数字和单个下划线/)).toBeInTheDocument();

    await user.click(toggle);
    expect(screen.queryByLabelText("存储表名")).not.toBeInTheDocument();
  });
});
