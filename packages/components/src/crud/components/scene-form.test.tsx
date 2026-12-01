import type { ApiClient, ApiResult, HttpClient } from "@vef-framework-react/core";
import type { ReactNode } from "react";

import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestApiClient, render, screen, waitFor } from "../../../test-utils";
import { useFormContext } from "../../form";
import { CrudStoreProvider, useCrudStore, useCrudStoreApi } from "../store";
import { SceneForm } from "./scene-form";

interface SceneFormValues {
  create: { title: string };
  update: { title: string };
}

function TitleField(): ReactNode {
  const { AppField } = useFormContext<{ title: string }>();

  return (
    <AppField name="title">
      {field => <field.Input label="标题" />}
    </AppField>
  );
}

function FormDriver(): ReactNode {
  const openForm = useCrudStore(state => state.openForm);
  const closeForm = useCrudStore(state => state.closeForm);

  return (
    <>
      <button
        type="button"
        onClick={() => openForm({ scene: "create", values: { title: "create-value" } })}
      >
        打开创建
      </button>

      <button
        type="button"
        onClick={() => openForm({ scene: "update", values: { title: "update-value" } })}
      >
        打开修改
      </button>

      <button
        type="button"
        onClick={() => openForm({
          scene: "update",
          values: { title: "drawer-value" },
          mode: "drawer"
        })}
      >
        打开抽屉
      </button>

      <button type="button" onClick={() => closeForm()}>
        关闭表单
      </button>
    </>
  );
}

function renderSceneForm(apiClient: ApiClient) {
  return render(
    <CrudStoreProvider initialState={{
      defaultSearchValues: undefined,
      sceneDefaultFormValues: {},
      selectedRowKeys: []
    }}
    >
      <SceneForm<SceneFormValues> renderForm={() => <TitleField />} />
      <FormDriver />
    </CrudStoreProvider>,
    { apiClient }
  );
}

describe("crud/scene-form close", () => {
  let apiClient: ApiClient;

  beforeEach(() => {
    apiClient = createTestApiClient();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("resets edited values when the form is closed via the store closeForm", async () => {
    const user = userEvent.setup();
    renderSceneForm(apiClient);

    await user.click(screen.getByRole("button", { name: "打开创建" }));
    const input = await screen.findByRole("textbox");
    expect(input).toHaveValue("create-value");

    await user.clear(input);
    await user.type(input, "edited");

    await user.click(screen.getByRole("button", { name: "关闭表单" }));
    await user.click(screen.getByRole("button", { name: "打开创建" }));

    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveValue("create-value");
    });
  });

  it("resets edited values when the form is closed via the modal close icon", async () => {
    const user = userEvent.setup();
    renderSceneForm(apiClient);

    await user.click(screen.getByRole("button", { name: "打开创建" }));
    const input = await screen.findByRole("textbox");

    await user.clear(input);
    await user.type(input, "edited");

    await user.click(screen.getByRole("button", { name: /close/i }));
    await user.click(screen.getByRole("button", { name: "打开修改" }));

    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveValue("update-value");
    });
  });

  it("resets edited values when a drawer form is closed via the store closeForm", async () => {
    const user = userEvent.setup();
    renderSceneForm(apiClient);

    await user.click(screen.getByRole("button", { name: "打开抽屉" }));
    const input = await screen.findByRole("textbox");
    expect(input).toHaveValue("drawer-value");

    await user.clear(input);
    await user.type(input, "edited");

    await user.click(screen.getByRole("button", { name: "关闭表单" }));
    await user.click(screen.getByRole("button", { name: "打开抽屉" }));

    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveValue("drawer-value");
    });
  });
});

interface MergePatchUpdateValues {
  id: string;
  title: string | null;
  category: string | null;
  enabled: boolean;
  sort: number | null;
  untouched?: string;
}

function UpdateFormFields(): ReactNode {
  const { AppField } = useFormContext<MergePatchUpdateValues>();

  return (
    <>
      <AppField name="title">
        {field => <field.Input label="标题" />}
      </AppField>

      <AppField name="category">
        {field => (
          <field.Select
            allowClear
            label="分类"
            options={[{ label: "默认", value: "default" }]}
          />
        )}
      </AppField>

      <AppField name="enabled">
        {field => <field.Bool label="启用" />}
      </AppField>

      <AppField name="sort">
        {field => <field.InputNumber label="排序" />}
      </AppField>
    </>
  );
}

function UpdateDriver(): ReactNode {
  const openForm = useCrudStore(state => state.openForm);
  const storeApi = useCrudStoreApi();

  useEffect(() => {
    storeApi.setState({ refetchQuery: vi.fn() });
  }, [storeApi]);

  return (
    <button
      type="button"
      onClick={() => openForm({
        scene: "update",
        values: {
          id: "row-1",
          title: "original",
          category: "default",
          enabled: true,
          sort: 3
        }
      })}
    >
      打开更新
    </button>
  );
}

function createUpdateCaptureMutation(
  apiClient: ApiClient,
  received: MergePatchUpdateValues[]
) {
  function handler(values: MergePatchUpdateValues): ApiResult<null> {
    received.push(values);

    return {
      code: 0,
      message: "ok",
      data: null
    };
  }

  return apiClient.createMutationFn<ApiResult<null>, MergePatchUpdateValues>(
    "items/update",
    (_http: Readonly<HttpClient>) => handler
  );
}

describe("crud/scene-form merge-patch submit", () => {
  let apiClient: ApiClient;

  beforeEach(() => {
    apiClient = createTestApiClient();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("delivers explicit null, false, and 0 to the update mutation while omitting untouched optional keys", async () => {
    const received: MergePatchUpdateValues[] = [];
    const updateMutation = createUpdateCaptureMutation(apiClient, received);

    const user = userEvent.setup();
    render(
      <CrudStoreProvider initialState={{
        defaultSearchValues: undefined,
        sceneDefaultFormValues: {},
        selectedRowKeys: []
      }}
      >
        <SceneForm<{ update: MergePatchUpdateValues }>
          formMutationFns={{ update: updateMutation }}
          renderForm={() => <UpdateFormFields />}
        />

        <UpdateDriver />
      </CrudStoreProvider>,
      { apiClient }
    );

    await user.click(screen.getByRole("button", { name: "打开更新" }));
    await user.clear(await screen.findByRole("textbox"));

    const clear = document.querySelector(".vef-select-clear");

    if (!(clear instanceof HTMLElement)) {
      throw new TypeError("select clear button not found");
    }

    await user.click(clear);
    await user.click(screen.getByRole("switch"));

    const spinbutton = screen.getByRole("spinbutton");
    await user.clear(spinbutton);
    await user.type(spinbutton, "0");

    await user.click(screen.getByRole("button", { name: /提\s*交/ }));

    await waitFor(() => {
      expect(received).toHaveLength(1);
    });

    const payload = received[0]!;
    const wireJson = JSON.stringify(payload);
    expect(JSON.parse(wireJson)).toEqual({
      id: "row-1",
      title: null,
      category: null,
      enabled: false,
      sort: 0
    });
    expect("untouched" in payload).toBe(false);
  });
});
