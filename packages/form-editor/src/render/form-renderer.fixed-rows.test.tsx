import type { ApiClient, AppContext, DataOption } from "@vef-framework-react/core";
import type { ReactNode } from "react";

import type {
  Block,
  ButtonField,
  CodeSetQueryFn,
  FieldOption,
  FormDataSource,
  FormSchema,
  FormServices,
  LinkageEvaluators,
  SubformNode,
  TextfieldField
} from "../types";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientProvider, AppContextProvider, createApiClient } from "@vef-framework-react/core";

import { createDefaultRegistry } from "../engine/registry/defaults";
import { RegistryProvider } from "../store/engine-provider";
import { FormRenderer } from "./form-renderer";

function makeField(key: string, overrides: Partial<TextfieldField> = {}): TextfieldField {
  return {
    id: `Field_${key}`,
    type: "textfield",
    key,
    label: key,
    ...overrides
  };
}

function submitButton(): ButtonField {
  return {
    id: "Field_submit",
    type: "button",
    label: "提交",
    action: "submit"
  };
}

function schemaOf(blocks: Block[], options: { dataSources?: FormDataSource[]; mobile?: Block[] } = {}): FormSchema {
  return {
    id: "Form_fixed_rows",
    version: 2,
    ...options.dataSources && { dataSources: options.dataSources },
    presentations: {
      pc: { children: blocks },
      ...options.mobile && { mobile: { children: options.mobile } }
    }
  };
}

function renderRuntime(
  form: ReactNode,
  { apiClient, appContext = {} }: { apiClient?: ApiClient; appContext?: AppContext } = {}
): void {
  const pc = createDefaultRegistry();
  const content = <RegistryProvider registries={{ pc, mobile: pc }}>{form}</RegistryProvider>;

  render(
    <AppContextProvider value={appContext}>
      {apiClient === undefined ? content : <ApiClientProvider value={apiClient}>{content}</ApiClientProvider>}
    </AppContextProvider>
  );
}

const evaluators: LinkageEvaluators = {
  evaluateAssignExpression: (source, values) => values[source]
};

const silence = Function.prototype as () => void;

function boundRemoteSubform(required = false): SubformNode {
  return {
    id: "Sub_remote",
    type: "subform",
    variant: "stack",
    key: "checks",
    label: "科室检查项",
    rows: {
      mode: "fixed",
      item: { key: "item" },
      required,
      rowSource: {
        kind: "single",
        dataSource: {
          kind: "remote",
          request: {
            resource: "hosp/checklist",
            action: "find_items",
            params: {
              deptId: { kind: "expression", source: "deptId" }
            }
          }
        }
      }
    },
    template: [makeField("note", { label: "整改措施" })]
  };
}

describe("FormRenderer fixed-row subform", () => {
  describe("static and ref-to-static sources", () => {
    it("renders a read-only header column in PC table mode without add or delete controls and preserves item snapshots on submit", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const subform: SubformNode = {
        id: "Sub_check",
        type: "subform",
        variant: "table",
        key: "checks",
        label: "依法执业自查",
        rows: {
          mode: "fixed",
          item: {
            key: "item",
            title: "自查内容",
            width: 280
          },
          required: true,
          rowSource: {
            kind: "single",
            dataSource: {
              kind: "static",
              options: [
                { label: "虚构不存在手术加收患者费用的（8分）", value: "fee_fake" },
                { label: "使用非卫生技术人员从事诊疗工作的（10分）", value: "non_licensed" }
              ]
            }
          }
        },
        template: [makeField("owner", { label: "责任人" })]
      };

      renderRuntime(<FormRenderer schema={schemaOf([subform, submitButton()])} onSubmit={onSubmit} />);

      const headerCell = screen.getByText("虚构不存在手术加收患者费用的（8分）");
      const firstRow = headerCell.closest("tr") as HTMLElement;

      expect(screen.getAllByText("自查内容").length).toBeGreaterThan(0);
      expect(headerCell).toBeInTheDocument();
      expect(screen.getByText("使用非卫生技术人员从事诊疗工作的（10分）")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /新增/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /删除/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /编\s*辑/ })).not.toBeInTheDocument();

      // Template columns are immediately editable without an operation column;
      // the row-header cell stays read-only.
      const inputs = within(firstRow).getAllByRole("textbox");
      expect(inputs).toHaveLength(1);
      await user.type(inputs[0] as HTMLElement, "张三");

      await user.click(screen.getByRole("button", { name: "提交" }));

      expect(onSubmit).toHaveBeenCalledWith({
        checks: [
          {
            item: { value: "fee_fake", label: "虚构不存在手术加收患者费用的（8分）" },
            owner: "张三"
          },
          {
            item: { value: "non_licensed", label: "使用非卫生技术人员从事诊疗工作的（10分）" },
            owner: ""
          }
        ]
      });
    });

    it("renders titled cards in PC stack mode from a ref-to-static source without add or delete controls", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const subform: SubformNode = {
        id: "Sub_ref",
        type: "subform",
        variant: "stack",
        key: "checks",
        label: "自查条款",
        rows: {
          mode: "fixed",
          item: { key: "clause" },
          rowSource: {
            kind: "single",
            dataSource: { kind: "ref", dataSourceId: "DS_items" }
          }
        },
        template: [makeField("note", { label: "问题描述" })]
      };
      const schema = schemaOf([subform, submitButton()], {
        dataSources: [
          {
            id: "DS_items",
            kind: "static",
            name: "检查条款",
            options: [
              { label: "条款甲", value: "a" },
              { label: "条款乙", value: "b" }
            ]
          }
        ]
      });

      renderRuntime(<FormRenderer schema={schema} onSubmit={onSubmit} />);

      expect(screen.getByText("条款甲")).toBeInTheDocument();
      expect(screen.getByText("条款乙")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /新增/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /删除此行/ })).not.toBeInTheDocument();

      const inputs = screen.getAllByRole("textbox", { name: "问题描述" });
      await user.type(inputs[0] as HTMLElement, "已核查");
      await user.click(screen.getByRole("button", { name: "提交" }));

      expect(onSubmit).toHaveBeenCalledWith({
        checks: [
          { clause: { value: "a", label: "条款甲" }, note: "已核查" },
          { clause: { value: "b", label: "条款乙" }, note: "" }
        ]
      });
    });
  });

  describe("codeSet source", () => {
    it("loads dictionary items via collectCodeSets and submits top-level item snapshots", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const apiClient = createApiClient({
        // eslint-disable-next-line unicorn/prefer-https -- non-routable test host
        http: { baseUrl: "http://vef-test.invalid" }
      });
      const load = vi.fn((codeSets: string[]): Record<string, DataOption[]> => Object.fromEntries(codeSets.map(codeSet => [
        codeSet,
        codeSet === "hosp.self_check"
          ? [
              {
                label: "执业资质核查",
                value: "qual",
                children: [{ label: "子项不应展开", value: "qual_child" }]
              },
              { label: "病历质量核查", value: "record" }
            ]
          : []
      ])));
      const queryFn: CodeSetQueryFn = apiClient.createQueryFn<Record<string, DataOption[]>, string[]>(
        "test/fixed-code-set",
        () => load
      );

      const subform: SubformNode = {
        id: "Sub_dict",
        type: "subform",
        variant: "stack",
        key: "checks",
        label: "字典检查表",
        rows: {
          mode: "fixed",
          item: { key: "item" },
          rowSource: {
            kind: "single",
            dataSource: { kind: "codeSet", codeSet: "hosp.self_check" }
          }
        },
        template: [makeField("note", { label: "说明" })]
      };

      renderRuntime(
        <FormRenderer schema={schemaOf([subform, submitButton()])} onSubmit={onSubmit} />,
        { apiClient, appContext: { codeSetQueryFn: queryFn } }
      );

      expect(await screen.findByText("执业资质核查")).toBeInTheDocument();
      expect(screen.getByText("病历质量核查")).toBeInTheDocument();
      expect(screen.queryByText("子项不应展开")).not.toBeInTheDocument();
      expect(load.mock.calls[0]?.[0]).toEqual(["hosp.self_check"]);

      const inputs = screen.getAllByRole("textbox", { name: "说明" });
      await user.type(inputs[0] as HTMLElement, "合格");
      await user.click(screen.getByRole("button", { name: "提交" }));

      expect(onSubmit).toHaveBeenCalledWith({
        checks: [
          { item: { value: "qual", label: "执业资质核查" }, note: "合格" },
          { item: { value: "record", label: "病历质量核查" }, note: "" }
        ]
      });
    });
  });

  describe("remote source and bound-parameter re-resolution", () => {
    it("rebuilds rows on bound-parameter change while keeping filled cells of surviving items", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const request = vi.fn((req: { params?: Record<string, unknown> }): Promise<FieldOption[]> => Promise.resolve(
        req.params?.deptId === "B"
          ? [
              { label: "条款二（B科版）", value: "c2" },
              { label: "条款三", value: "c3" }
            ]
          : [
              { label: "条款一", value: "c1" },
              { label: "条款二", value: "c2" }
            ]
      ));
      const services: FormServices = { request };

      renderRuntime(
        <FormRenderer
          defaultValues={{ deptId: "A" }}
          evaluators={evaluators}
          schema={schemaOf([makeField("deptId", { label: "科室" }), boundRemoteSubform(), submitButton()])}
          services={services}
          onSubmit={onSubmit}
        />
      );

      expect(await screen.findByText("条款一")).toBeInTheDocument();
      expect(screen.getByText("条款二")).toBeInTheDocument();

      const initialNotes = screen.getAllByRole("textbox", { name: "整改措施" });
      await user.type(initialNotes[0] as HTMLElement, "将随c1丢弃");
      await user.type(initialNotes[1] as HTMLElement, "保留的整改措施");

      // Change the bound parameter from A to B.
      const deptInput = screen.getByRole("textbox", { name: "科室" });
      await user.clear(deptInput);
      await user.type(deptInput, "B");

      expect(await screen.findByText("条款二（B科版）")).toBeInTheDocument();
      expect(screen.getByText("条款三")).toBeInTheDocument();
      expect(screen.queryByText("条款一")).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "提交" }));

      expect(onSubmit).toHaveBeenCalledWith({
        deptId: "B",
        checks: [
          { item: { value: "c2", label: "条款二（B科版）" }, note: "保留的整改措施" },
          { item: { value: "c3", label: "条款三" }, note: "" }
        ]
      });
    });

    it("locks onto stored non-empty defaultValues without calling the request service even when bound params change", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const request = vi.fn().mockResolvedValue([{ label: "线上新条款", value: "live" }]);
      const services: FormServices = { request };

      renderRuntime(
        <FormRenderer
          evaluators={evaluators}
          schema={schemaOf([makeField("deptId", { label: "科室" }), boundRemoteSubform(), submitButton()])}
          services={services}
          defaultValues={{
            deptId: "A",
            checks: [{ item: { value: "old_1", label: "历史快照条款" }, note: "原记录" }]
          }}
          onSubmit={onSubmit}
        />
      );

      expect(screen.getByText("历史快照条款")).toBeInTheDocument();
      expect(screen.getByDisplayValue("原记录")).toBeInTheDocument();
      expect(request).not.toHaveBeenCalled();

      const deptInput = screen.getByRole("textbox", { name: "科室" });
      await user.clear(deptInput);
      await user.type(deptInput, "B");

      expect(request).not.toHaveBeenCalled();
      expect(screen.getByText("历史快照条款")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "提交" }));

      expect(onSubmit).toHaveBeenCalledWith({
        deptId: "B",
        checks: [{ item: { value: "old_1", label: "历史快照条款" }, note: "原记录" }]
      });
    });

    it("shows loading state while pending, clears rows and shows error on failure, and blocks required submission", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const deferred = Promise.withResolvers<FieldOption[]>();
      const warn = vi.spyOn(console, "warn").mockImplementation(silence);
      const request = vi.fn(() => deferred.promise);

      renderRuntime(
        <FormRenderer
          evaluators={evaluators}
          schema={schemaOf([boundRemoteSubform(true), submitButton()])}
          services={{ request }}
          onSubmit={onSubmit}
        />
      );

      expect(await screen.findByRole("status")).toHaveTextContent("正在加载行项目…");

      deferred.reject(new Error("network down"));

      expect(await screen.findByRole("alert")).toHaveTextContent("行项目加载失败");

      await user.click(screen.getByRole("button", { name: "提交" }));

      await waitFor(() => {
        expect(screen.getByText("此项为必填")).toBeInTheDocument();
      });
      expect(onSubmit).not.toHaveBeenCalled();

      warn.mockRestore();
    });

    it("blocks submission when required is true and the resolved source is empty, and allows submission when optional", async () => {
      const user = userEvent.setup();
      const onRequiredSubmit = vi.fn();
      const services: FormServices = { request: vi.fn().mockResolvedValue([]) };

      const { unmount } = renderRuntimeWithUnmount(
        <FormRenderer
          evaluators={evaluators}
          schema={schemaOf([boundRemoteSubform(true), submitButton()])}
          services={services}
          onSubmit={onRequiredSubmit}
        />
      );

      expect(await screen.findByText("暂无行项目")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "提交" }));

      await waitFor(() => {
        expect(screen.getByText("此项为必填")).toBeInTheDocument();
      });
      expect(onRequiredSubmit).not.toHaveBeenCalled();

      unmount();

      const onOptionalSubmit = vi.fn();
      renderRuntime(
        <FormRenderer
          evaluators={evaluators}
          schema={schemaOf([boundRemoteSubform(false), submitButton()])}
          services={services}
          onSubmit={onOptionalSubmit}
        />
      );

      expect(await screen.findByText("暂无行项目")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "提交" }));

      await waitFor(() => {
        expect(onOptionalSubmit).toHaveBeenCalledWith({ checks: [] });
      });
    });
  });

  describe("grouped fixed-row subform", () => {
    it("merges mixed sources (static + codeSet + remote), omits empty groups, isolates duplicate item values across groups, and submits both group and item snapshots", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const apiClient = createApiClient({
        // eslint-disable-next-line unicorn/prefer-https -- non-routable test host
        http: { baseUrl: "http://vef-test.invalid" }
      });
      const loadCodeSets = vi.fn((codeSets: string[]): Record<string, DataOption[]> => Object.fromEntries(codeSets.map(codeSet => [
        codeSet,
        codeSet === "hosp.safety"
          ? [{ label: "消防通道", value: "common" }]
          : []
      ])));
      const queryFn: CodeSetQueryFn = apiClient.createQueryFn<Record<string, DataOption[]>, string[]>(
        "test/grouped-code-set",
        () => loadCodeSets
      );
      const request = vi.fn((req: { resource: string }): Promise<FieldOption[]> => {
        if (req.resource === "hosp/empty") {
          return Promise.resolve([]);
        }

        return Promise.resolve([{ label: "院感巡检", value: "inf" }]);
      });

      const subform: SubformNode = {
        id: "Sub_grouped_mixed",
        type: "subform",
        variant: "stack",
        key: "checks",
        label: "分组巡检",
        rows: {
          mode: "fixed",
          item: { key: "item", title: "检查项" },
          required: true,
          rowSource: {
            kind: "grouped",
            group: { key: "category", display: { kind: "column" } },
            groups: [
              {
                value: "basic",
                label: "基础项",
                dataSource: {
                  kind: "static",
                  options: [{ label: "基础通用", value: "common" }]
                }
              },
              {
                value: "empty_group",
                label: "空分组不应显示",
                dataSource: {
                  kind: "remote",
                  request: { resource: "hosp/empty", action: "list" }
                }
              },
              {
                value: "safety",
                label: "安全项",
                dataSource: { kind: "codeSet", codeSet: "hosp.safety" }
              },
              {
                value: "remote_grp",
                label: "动态项",
                dataSource: {
                  kind: "remote",
                  request: { resource: "hosp/infection", action: "list" }
                }
              }
            ]
          }
        },
        template: [makeField("note", { label: "记录" })]
      };

      renderRuntime(
        <FormRenderer schema={schemaOf([subform, submitButton()])} services={{ request }} onSubmit={onSubmit} />,
        { apiClient, appContext: { codeSetQueryFn: queryFn } }
      );

      expect(await screen.findByText("院感巡检")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "基础项" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "安全项" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "动态项" })).toBeInTheDocument();
      expect(screen.queryByText("空分组不应显示")).not.toBeInTheDocument();
      expect(loadCodeSets.mock.calls[0]?.[0]).toEqual(["hosp.safety"]);

      const inputs = screen.getAllByRole("textbox", { name: "记录" });
      expect(inputs).toHaveLength(3);
      await user.type(inputs[0] as HTMLElement, "基础已查");
      await user.type(inputs[1] as HTMLElement, "消防已查");
      await user.type(inputs[2] as HTMLElement, "院感已查");
      await user.click(screen.getByRole("button", { name: "提交" }));

      expect(onSubmit).toHaveBeenCalledWith({
        checks: [
          {
            category: { value: "basic", label: "基础项" },
            item: { value: "common", label: "基础通用" },
            note: "基础已查"
          },
          {
            category: { value: "safety", label: "安全项" },
            item: { value: "common", label: "消防通道" },
            note: "消防已查"
          },
          {
            category: { value: "remote_grp", label: "动态项" },
            item: { value: "inf", label: "院感巡检" },
            note: "院感已查"
          }
        ]
      });
    });

    it("clears the entire grouped table and blocks required submission when any group's source fails", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const warn = vi.spyOn(console, "warn").mockImplementation(silence);
      const request = vi.fn().mockRejectedValue(new Error("remote failed"));

      const subform: SubformNode = {
        id: "Sub_grouped_err",
        type: "subform",
        variant: "table",
        key: "checks",
        label: "分组检查表",
        rows: {
          mode: "fixed",
          item: { key: "item" },
          required: true,
          rowSource: {
            kind: "grouped",
            group: { key: "group", display: { kind: "column" } },
            groups: [
              {
                value: "static_ok",
                label: "静态正常组",
                dataSource: { kind: "static", options: [{ label: "正常项", value: "ok" }] }
              },
              {
                value: "remote_bad",
                label: "接口失败组",
                dataSource: {
                  kind: "remote",
                  request: { resource: "hosp/fail", action: "list" }
                }
              }
            ]
          }
        },
        template: [makeField("note", { label: "备注" })]
      };

      renderRuntime(<FormRenderer schema={schemaOf([subform, submitButton()])} services={{ request }} onSubmit={onSubmit} />);

      expect(await screen.findByRole("alert")).toHaveTextContent("行项目加载失败");
      // Even the static group's row is cleared so a partial table is never submitted.
      expect(screen.queryByText("正常项")).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "提交" }));
      await waitFor(() => {
        expect(screen.getByText("此项为必填")).toBeInTheDocument();
      });
      expect(onSubmit).not.toHaveBeenCalled();

      warn.mockRestore();
    });

    it("preserves filled cells by (group, item) composite key across bound-parameter re-fetches", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const request = vi.fn((req: { params?: Record<string, unknown> }): Promise<FieldOption[]> => Promise.resolve(
        req.params?.deptId === "B"
          ? [
              { label: "同值项（B版）", value: "shared" },
              { label: "新增项", value: "extra" }
            ]
          : [{ label: "同值项（A版）", value: "shared" }]
      ));

      const subform: SubformNode = {
        id: "Sub_grouped_refetch",
        type: "subform",
        variant: "stack",
        key: "checks",
        label: "分组联动表",
        rows: {
          mode: "fixed",
          item: { key: "item" },
          rowSource: {
            kind: "grouped",
            group: { key: "group", display: { kind: "column" } },
            groups: [
              {
                value: "g_static",
                label: "静态组",
                dataSource: {
                  kind: "static",
                  options: [{ label: "静态同值项", value: "shared" }]
                }
              },
              {
                value: "g_remote",
                label: "动态组",
                dataSource: {
                  kind: "remote",
                  request: {
                    resource: "hosp/items",
                    action: "list",
                    params: { deptId: { kind: "expression", source: "deptId" } }
                  }
                }
              }
            ]
          }
        },
        template: [makeField("note", { label: "说明" })]
      };

      renderRuntime(
        <FormRenderer
          defaultValues={{ deptId: "A" }}
          evaluators={evaluators}
          schema={schemaOf([makeField("deptId", { label: "科室" }), subform, submitButton()])}
          services={{ request }}
          onSubmit={onSubmit}
        />
      );

      expect(await screen.findByText("同值项（A版）")).toBeInTheDocument();
      const inputs = screen.getAllByRole("textbox", { name: "说明" });
      await user.type(inputs[0] as HTMLElement, "静态组说明");
      await user.type(inputs[1] as HTMLElement, "动态组说明");

      const deptInput = screen.getByRole("textbox", { name: "科室" });
      await user.clear(deptInput);
      await user.type(deptInput, "B");

      expect(await screen.findByText("同值项（B版）")).toBeInTheDocument();
      expect(screen.getByText("新增项")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "提交" }));

      expect(onSubmit).toHaveBeenCalledWith({
        deptId: "B",
        checks: [
          {
            group: { value: "g_static", label: "静态组" },
            item: { value: "shared", label: "静态同值项" },
            note: "静态组说明"
          },
          {
            group: { value: "g_remote", label: "动态组" },
            item: { value: "shared", label: "同值项（B版）" },
            note: "动态组说明"
          },
          {
            group: { value: "g_remote", label: "动态组" },
            item: { value: "extra", label: "新增项" },
            note: ""
          }
        ]
      });
    });

    it("locks stored non-empty grouped defaultValues without calling remote sources even when bound params change", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const request = vi.fn().mockResolvedValue([{ label: "线上项", value: "live" }]);

      const subform: SubformNode = {
        id: "Sub_grouped_locked",
        type: "subform",
        variant: "table",
        key: "checks",
        label: "历史分组表",
        rows: {
          mode: "fixed",
          item: { key: "item" },
          rowSource: {
            kind: "grouped",
            group: { key: "category", display: { kind: "column" } },
            groups: [
              {
                value: "g_live",
                label: "实时组",
                dataSource: {
                  kind: "remote",
                  request: {
                    resource: "hosp/items",
                    action: "list",
                    params: { deptId: { kind: "expression", source: "deptId" } }
                  }
                }
              }
            ]
          }
        },
        template: [makeField("note", { label: "备注" })]
      };

      renderRuntime(
        <FormRenderer
          evaluators={evaluators}
          schema={schemaOf([makeField("deptId", { label: "科室" }), subform, submitButton()])}
          services={{ request }}
          defaultValues={{
            deptId: "A",
            checks: [
              {
                category: { value: "old_grp", label: "历史分组" },
                item: { value: "old_item", label: "历史项" },
                note: "历史记录"
              }
            ]
          }}
          onSubmit={onSubmit}
        />
      );

      expect(screen.getByText("历史分组")).toBeInTheDocument();
      expect(screen.getByText("历史项")).toBeInTheDocument();
      expect(request).not.toHaveBeenCalled();

      const deptInput = screen.getByRole("textbox", { name: "科室" });
      await user.clear(deptInput);
      await user.type(deptInput, "B");

      expect(request).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: "提交" }));
      expect(onSubmit).toHaveBeenCalledWith({
        deptId: "B",
        checks: [
          {
            category: { value: "old_grp", label: "历史分组" },
            item: { value: "old_item", label: "历史项" },
            note: "历史记录"
          }
        ]
      });
    });

    it("evaluates row-scope linkage reading $form.<groupKey>.value on grouped rows", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const subform: SubformNode = {
        id: "Sub_grouped_linkage",
        type: "subform",
        variant: "table",
        key: "checks",
        label: "分组联动",
        rows: {
          mode: "fixed",
          item: { key: "item" },
          rowSource: {
            kind: "grouped",
            group: { key: "category", display: { kind: "column" } },
            groups: [
              {
                value: "basic",
                label: "基础项",
                dataSource: { kind: "static", options: [{ label: "项1", value: "1" }] }
              },
              {
                value: "critical",
                label: "关键项",
                dataSource: { kind: "static", options: [{ label: "项2", value: "2" }] }
              }
            ]
          }
        },
        template: [
          makeField("note", {
            label: "说明",
            linkage: {
              rules: [
                {
                  id: "R_critical_required",
                  trigger: {
                    kind: "condition",
                    condition: {
                      kind: "expression",
                      source: "$form.category?.value === 'critical'"
                    }
                  },
                  actions: [{ type: "require" }]
                }
              ]
            }
          })
        ]
      };

      renderRuntime(<FormRenderer schema={schemaOf([subform, submitButton()])} onSubmit={onSubmit} />);

      // Submit empty: only row 1 (category === "critical") fails required validation.
      await user.click(screen.getByRole("button", { name: "提交" }));
      expect(await screen.findAllByRole("alert")).toHaveLength(1);
      expect(onSubmit).not.toHaveBeenCalled();

      const inputs = screen.getAllByRole("textbox");
      await user.type(inputs[1] as HTMLElement, "已核实");
      await user.click(screen.getByRole("button", { name: "提交" }));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith({
          checks: [
            {
              category: { value: "basic", label: "基础项" },
              item: { value: "1", label: "项1" },
              note: ""
            },
            {
              category: { value: "critical", label: "关键项" },
              item: { value: "2", label: "项2" },
              note: "已核实"
            }
          ]
        });
      });
    });
  });
});

function renderRuntimeWithUnmount(form: ReactNode) {
  const pc = createDefaultRegistry();

  return render(
    <RegistryProvider registries={{ pc, mobile: pc }}>
      {form}
    </RegistryProvider>
  );
}
