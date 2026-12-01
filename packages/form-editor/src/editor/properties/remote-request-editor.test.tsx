import type { ReactElement } from "react";

import type { DataSourceApi, DataSourceApiParam, DataSourceApiParamLocation, RemoteDataSourceRequest } from "../../types";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { DataSourceApisProvider } from "../data-source-apis";
import { CatalogRemoteRequestEditor, RequestParamsEditor } from "./remote-request-editor";

interface RequestHarnessProps {
  apis?: DataSourceApi[];
  initial: RemoteDataSourceRequest;
  onCommit?: (next: RemoteDataSourceRequest) => void;
}

/**
 * Stateful round-trip harness mirroring the controlled usage in the
 * option-source editors and the `api_call` action.
 */
function RequestHarness({
  apis,
  initial,
  onCommit
}: RequestHarnessProps): ReactElement {
  const [request, setRequest] = useState(initial);

  return (
    <DataSourceApisProvider apis={apis}>
      <CatalogRemoteRequestEditor
        request={request}
        onChange={next => {
          onCommit?.(next);
          setRequest(next);
        }}
      />
    </DataSourceApisProvider>
  );
}

interface ParamsHarnessProps {
  channel?: DataSourceApiParamLocation;
  declared?: DataSourceApiParam[];
  initial?: RemoteDataSourceRequest["params"];
  onCommit?: (next: RemoteDataSourceRequest["params"]) => void;
}

function ParamsHarness({
  channel = "params",
  declared,
  initial,
  onCommit
}: ParamsHarnessProps): ReactElement {
  const [params, setParams] = useState(initial);

  return (
    <RequestParamsEditor
      channel={channel}
      declared={declared}
      params={params}
      onChange={next => {
        onCommit?.(next);
        setParams(next);
      }}
    />
  );
}

const TWO_PARAMS: RemoteDataSourceRequest = {
  resource: "sys/ward",
  action: "find_options",
  params: {
    deptId: { kind: "literal", value: "1" },
    wardId: { kind: "expression", source: "$form.x" }
  }
};

describe("CatalogRemoteRequestEditor", () => {
  it("drops the version key when the version is cleared", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();

    render(<RequestHarness initial={{ ...TWO_PARAMS, version: "v2" }} onCommit={onCommit} />);

    await user.clear(screen.getByRole("textbox", { name: "版本" }));

    expect(onCommit).toHaveBeenLastCalledWith(expect.not.objectContaining({ version: expect.anything() }));
  });

  describe("when a parameter is renamed", () => {
    it("commits a name nothing else holds", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(<RequestHarness initial={TWO_PARAMS} onCommit={onCommit} />);

      const [, second] = screen.getAllByPlaceholderText("参数名");
      await user.clear(second as HTMLElement);
      await user.type(second as HTMLElement, "unitId{Enter}");

      expect(onCommit).toHaveBeenLastCalledWith(expect.objectContaining({
        params: {
          deptId: { kind: "literal", value: "1" },
          unitId: { kind: "expression", source: "$form.x" }
        }
      }));
    });

    it("never commits a name another parameter holds", async () => {
      // A record keeps the LAST entry for a duplicate key, so committing the
      // collision would delete the other row — its literal "1" and all.
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(<RequestHarness initial={TWO_PARAMS} onCommit={onCommit} />);

      const [, second] = screen.getAllByPlaceholderText("参数名");
      await user.clear(second as HTMLElement);
      await user.type(second as HTMLElement, "deptId{Enter}");

      expect(onCommit).not.toHaveBeenCalled();
      expect(screen.getAllByPlaceholderText("参数名")).toHaveLength(2);
    });

    it("warns while the draft collides", async () => {
      const user = userEvent.setup();

      render(<RequestHarness initial={TWO_PARAMS} />);

      const [, second] = screen.getAllByPlaceholderText("参数名");
      await user.clear(second as HTMLElement);
      await user.type(second as HTMLElement, "deptId");

      expect(screen.getByText("参数名已存在")).toBeInTheDocument();
    });

    it("keeps the previous name when the draft is left blank", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(<RequestHarness initial={TWO_PARAMS} onCommit={onCommit} />);

      const [, second] = screen.getAllByPlaceholderText("参数名");
      await user.clear(second as HTMLElement);
      await user.tab();

      expect(onCommit).not.toHaveBeenCalled();
      expect(screen.getByDisplayValue("wardId")).toBeInTheDocument();
    });
  });

  describe("in custom mode with meta channel", () => {
    it("edits meta entries independently from params", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(<RequestHarness initial={{ resource: "org/ward", action: "find_options" }} onCommit={onCommit} />);

      await user.click(screen.getByRole("button", { name: /新增元数据/ }));
      await user.type(screen.getByPlaceholderText("固定值"), "name");
      await user.type(screen.getByPlaceholderText("元数据名"), "labelColumn{Enter}");

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_options",
        meta: {
          labelColumn: { kind: "literal", value: "name" }
        }
      });
    });

    it("omits the meta key when its last entry is deleted", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(
        <RequestHarness
          initial={{
            resource: "org/ward",
            action: "find_options",
            meta: { keyword: { kind: "literal", value: "icu" } }
          }}
          onCommit={onCommit}
        />
      );

      await user.click(screen.getByRole("button", { name: "删除元数据" }));

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_options"
      });
    });
  });

  describe("in catalog mode with in: params | meta", () => {
    const MIXED_API: DataSourceApi = {
      label: "病区分页查询",
      resource: "org/ward",
      action: "find_page",
      params: [
        {
          in: "meta",
          name: "keyword",
          label: "关键字",
          required: true
        },
        {
          in: "meta",
          name: "size",
          label: "每页条数",
          defaultValue: { kind: "literal", value: 50 }
        },
        {
          name: "scope",
          label: "范围",
          defaultValue: { kind: "literal", value: "active" }
        }
      ]
    };

    it("populates defaults into each parameter's declared channel when picking an API", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(<RequestHarness apis={[MIXED_API]} initial={{ resource: "", action: "" }} onCommit={onCommit} />);

      await user.click(screen.getByRole("combobox", { name: "接口" }));
      await user.click(await screen.findByText("病区分页查询"));

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_page",
        params: {
          scope: { kind: "literal", value: "active" }
        },
        meta: {
          size: { kind: "literal", value: 50 }
        }
      });
    });

    it("reads back and writes in: meta parameters to request.meta without touching request.params", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(
        <RequestHarness
          apis={[MIXED_API]}
          initial={{
            resource: "org/ward",
            action: "find_page",
            params: { scope: { kind: "literal", value: "active" } },
            meta: { size: { kind: "literal", value: 50 } }
          }}
          onCommit={onCommit}
        />
      );

      expect(screen.getByDisplayValue("50")).toBeInTheDocument();
      expect(screen.getByDisplayValue("active")).toBeInTheDocument();

      await user.type(screen.getByPlaceholderText("必填"), "icu");

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_page",
        params: { scope: { kind: "literal", value: "active" } },
        meta: {
          size: { kind: "literal", value: 50 },
          keyword: { kind: "literal", value: "icu" }
        }
      });
    });

    it("renders symmetric extra sections for both params and meta channels", () => {
      render(
        <RequestHarness
          apis={[MIXED_API]}
          initial={{
            resource: "org/ward",
            action: "find_page",
            params: { scope: { kind: "literal", value: "active" } },
            meta: { size: { kind: "literal", value: 50 } }
          }}
        />
      );

      expect(screen.getByText("额外请求参数（params）")).toBeInTheDocument();
      expect(screen.getByText("未在目录中声明的额外请求参数")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /新增参数/ })).toBeInTheDocument();

      expect(screen.getByText("额外请求元数据（meta）")).toBeInTheDocument();
      expect(screen.getByText("未在目录中声明的额外元数据参数")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /新增元数据/ })).toBeInTheDocument();
    });

    it("allows adding undeclared entries to both params and meta channels", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(
        <RequestHarness
          apis={[MIXED_API]}
          initial={{
            resource: "org/ward",
            action: "find_page",
            params: { scope: { kind: "literal", value: "active" } },
            meta: { size: { kind: "literal", value: 50 } }
          }}
          onCommit={onCommit}
        />
      );

      await user.click(screen.getByRole("button", { name: /新增参数/ }));
      await user.type(screen.getByPlaceholderText("固定值"), "t1");
      await user.type(screen.getByPlaceholderText("参数名"), "tenantId{Enter}");

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_page",
        params: {
          scope: { kind: "literal", value: "active" },
          tenantId: { kind: "literal", value: "t1" }
        },
        meta: {
          size: { kind: "literal", value: 50 }
        }
      });

      await user.click(screen.getByRole("button", { name: /新增元数据/ }));
      const valueInputs = screen.getAllByPlaceholderText("固定值");
      await user.type(valueInputs.at(-1) as HTMLElement, "name");
      await user.type(screen.getByPlaceholderText("元数据名"), "labelColumn{Enter}");

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_page",
        params: {
          scope: { kind: "literal", value: "active" },
          tenantId: { kind: "literal", value: "t1" }
        },
        meta: {
          size: { kind: "literal", value: 50 },
          labelColumn: { kind: "literal", value: "name" }
        }
      });
    });

    it("shows, edits, and removes existing undeclared entries on both params and meta channels", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(
        <RequestHarness
          apis={[MIXED_API]}
          initial={{
            resource: "org/ward",
            action: "find_page",
            params: {
              scope: { kind: "literal", value: "active" },
              extraParam: { kind: "literal", value: "p1" }
            },
            meta: {
              size: { kind: "literal", value: 50 },
              extraMeta: { kind: "literal", value: "m1" }
            }
          }}
          onCommit={onCommit}
        />
      );

      expect(screen.getByDisplayValue("extraParam")).toBeInTheDocument();
      expect(screen.getByDisplayValue("extraMeta")).toBeInTheDocument();

      const extraParamValue = screen.getByDisplayValue("p1");
      await user.clear(extraParamValue);
      await user.type(extraParamValue, "p2");

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_page",
        params: {
          scope: { kind: "literal", value: "active" },
          extraParam: { kind: "literal", value: "p2" }
        },
        meta: {
          size: { kind: "literal", value: 50 },
          extraMeta: { kind: "literal", value: "m1" }
        }
      });

      const extraMetaValue = screen.getByDisplayValue("m1");
      await user.clear(extraMetaValue);
      await user.type(extraMetaValue, "m2");

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_page",
        params: {
          scope: { kind: "literal", value: "active" },
          extraParam: { kind: "literal", value: "p2" }
        },
        meta: {
          size: { kind: "literal", value: 50 },
          extraMeta: { kind: "literal", value: "m2" }
        }
      });

      await user.click(screen.getByRole("button", { name: "删除参数" }));
      await user.click(screen.getByRole("button", { name: "删除元数据" }));

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_page",
        params: { scope: { kind: "literal", value: "active" } },
        meta: { size: { kind: "literal", value: 50 } }
      });
    });

    it("checks extra name collisions per channel independently", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(
        <RequestHarness
          apis={[MIXED_API]}
          initial={{
            resource: "org/ward",
            action: "find_page",
            params: { scope: { kind: "literal", value: "active" } },
            meta: { size: { kind: "literal", value: 50 } }
          }}
          onCommit={onCommit}
        />
      );

      await user.click(screen.getByRole("button", { name: /新增元数据/ }));
      const metaNameInput = screen.getByPlaceholderText("元数据名");
      await user.type(metaNameInput, "keyword");

      expect(screen.getByText("元数据名已存在")).toBeInTheDocument();

      await user.type(metaNameInput, "{Enter}");
      expect(onCommit).not.toHaveBeenCalled();

      await user.clear(metaNameInput);
      await user.type(metaNameInput, "scope{Enter}");

      expect(onCommit).toHaveBeenLastCalledWith({
        resource: "org/ward",
        action: "find_page",
        params: { scope: { kind: "literal", value: "active" } },
        meta: {
          size: { kind: "literal", value: 50 },
          scope: { kind: "literal", value: "" }
        }
      });
    });
  });
});

describe("RequestParamsEditor", () => {
  describe("channel copy", () => {
    it("renders params channel wording from the channel copy table", async () => {
      const user = userEvent.setup();

      render(
        <ParamsHarness
          channel="params"
          initial={{
            deptId: { kind: "literal", value: "1" },
            wardId: { kind: "literal", value: "2" }
          }}
        />
      );

      expect(screen.getByText("请求参数")).toBeInTheDocument();
      expect(screen.getByText("支持固定值、引用字段 / 变量或表达式")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /新增参数/ })).toBeInTheDocument();
      expect(screen.getAllByPlaceholderText("参数名")).toHaveLength(2);
      expect(screen.getAllByRole("button", { name: "删除参数" })).toHaveLength(2);

      const [, second] = screen.getAllByPlaceholderText("参数名");
      await user.clear(second as HTMLElement);
      await user.type(second as HTMLElement, "deptId");

      expect(screen.getByText("参数名已存在")).toBeInTheDocument();
    });

    it("renders meta channel wording from the channel copy table", async () => {
      const user = userEvent.setup();

      render(
        <ParamsHarness
          channel="meta"
          initial={{
            page: { kind: "literal", value: 1 },
            size: { kind: "literal", value: 20 }
          }}
        />
      );

      expect(screen.getByText("请求元数据（meta）")).toBeInTheDocument();
      expect(screen.getByText("查询条件、分页、选项列配置等（CRUD 读接口从此通道读取）")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /新增元数据/ })).toBeInTheDocument();
      expect(screen.getAllByPlaceholderText("元数据名")).toHaveLength(2);
      expect(screen.getAllByRole("button", { name: "删除元数据" })).toHaveLength(2);

      const [, second] = screen.getAllByPlaceholderText("元数据名");
      await user.clear(second as HTMLElement);
      await user.type(second as HTMLElement, "page");

      expect(screen.getByText("元数据名已存在")).toBeInTheDocument();
    });
  });

  describe("when parameters are added", () => {
    it("keeps several unnamed rows apart", async () => {
      const user = userEvent.setup();

      render(<ParamsHarness />);

      await user.click(screen.getByRole("button", { name: /新增参数/ }));
      await user.click(screen.getByRole("button", { name: /新增参数/ }));

      expect(screen.getAllByPlaceholderText("参数名")).toHaveLength(2);
    });

    it("stores nothing until a row is named", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(<ParamsHarness onCommit={onCommit} />);

      await user.click(screen.getByRole("button", { name: /新增参数/ }));
      await user.type(screen.getByPlaceholderText("固定值"), "7");

      expect(onCommit).not.toHaveBeenCalled();
    });

    it("stores a named row with the value typed before it was named", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(<ParamsHarness onCommit={onCommit} />);

      await user.click(screen.getByRole("button", { name: /新增参数/ }));
      await user.type(screen.getByPlaceholderText("固定值"), "7");
      await user.type(screen.getByPlaceholderText("参数名"), "size{Enter}");

      expect(onCommit).toHaveBeenLastCalledWith({ size: { kind: "literal", value: "7" } });
    });
  });

  describe("when the parameters are declared", () => {
    const declared: DataSourceApiParam[] = [
      {
        name: "parentId",
        label: "上级部门",
        required: true,
        description: "留空查询顶级部门"
      }
    ];

    it("lists each declared parameter under its label", () => {
      render(<ParamsHarness declared={declared} />);

      expect(screen.getByText("上级部门")).toBeInTheDocument();
      expect(screen.getByText("parentId")).toBeInTheDocument();
      expect(screen.getByText("留空查询顶级部门")).toBeInTheDocument();
    });

    it("flags a required parameter while it is unbound", () => {
      render(<ParamsHarness declared={declared} />);

      expect(screen.getByText("必填参数尚未绑定")).toBeInTheDocument();
    });

    it("binds a value under the declared name", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(<ParamsHarness declared={declared} onCommit={onCommit} />);

      await user.type(screen.getByPlaceholderText("必填"), "d1");

      expect(onCommit).toHaveBeenLastCalledWith({ parentId: { kind: "literal", value: "d1" } });
    });

    it("omits a declared parameter once its value is cleared", async () => {
      const user = userEvent.setup();
      const onCommit = vi.fn();

      render(<ParamsHarness declared={declared} initial={{ parentId: { kind: "literal", value: "d1" } }} onCommit={onCommit} />);

      await user.clear(screen.getByDisplayValue("d1"));

      expect(onCommit).toHaveBeenLastCalledWith(undefined);
    });
  });
});
