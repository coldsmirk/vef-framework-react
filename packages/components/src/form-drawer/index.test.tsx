import type { ApiClient, ApiResult, HttpClient } from "@vef-framework-react/core";
import type { ReactNode } from "react";

import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestApiClient, render, screen, waitFor } from "../../test-utils";
import { useFormContext } from "../form";
import { FormDrawer } from "./index";

interface PostValues {
  title: string;
}

interface PostResponse {
  id: number;
}

const RESPONSE_OK: ApiResult<PostResponse> = {
  code: 0,
  message: "ok",
  data: { id: 42 }
};

function okHandler(): ApiResult<PostResponse> {
  return RESPONSE_OK;
}

function okFactory(_http: Readonly<HttpClient>): typeof okHandler {
  return okHandler;
}

function buildOkMutationFn(apiClient: ApiClient) {
  return apiClient.createMutationFn<ApiResult<PostResponse>, PostValues>(
    "posts/create",
    okFactory
  );
}

function TitleField(): ReactNode {
  const { AppField } = useFormContext<PostValues>();

  return (
    <AppField name="title">
      {field => <field.Input label="标题" />}
    </AppField>
  );
}

function renderTitleField(apiClient: ApiClient, formLayout?: { layout: "horizontal" | "vertical" }) {
  render(
    <FormDrawer<PostValues> open defaultValues={{ title: "" }} formLayout={formLayout} title="编辑">
      {formApi => (
        <formApi.AppField name="title">
          {field => <field.Input label="标题" />}
        </formApi.AppField>
      )}
    </FormDrawer>,
    { apiClient }
  );

  return screen.getByText("标题").closest(".vef-form-item");
}

describe("form-drawer/FormDrawer", () => {
  let apiClient: ApiClient;

  beforeEach(() => {
    apiClient = createTestApiClient();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("visibility", () => {
    it("renders the drawer with the provided title when open is true", () => {
      render(<FormDrawer<PostValues> open title="编辑文章" />, { apiClient });

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByText("编辑文章")).toBeInTheDocument();
    });

    it("does not render the drawer when open is false", () => {
      render(<FormDrawer<PostValues> title="编辑文章" />, { apiClient });

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  describe("close", () => {
    it("invokes onClose when the close button is clicked", async () => {
      const onClose = vi.fn();
      const user = userEvent.setup();

      render(
        <FormDrawer<PostValues>
          open
          defaultValues={{ title: "x" }}
          title="编辑"
          onClose={onClose}
        />,
        { apiClient }
      );

      await user.click(screen.getByRole("button", { name: "关闭" }));

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("resets the form when closed so the next open starts from the new defaultValues", async () => {
      const user = userEvent.setup();

      const { rerender } = render(
        <FormDrawer<PostValues> open defaultValues={{ title: "first" }} title="编辑">
          <TitleField />
        </FormDrawer>,
        { apiClient }
      );

      const input = screen.getByRole("textbox");
      expect(input).toHaveValue("first");

      await user.clear(input);
      await user.type(input, "edited");

      rerender(
        <FormDrawer<PostValues> defaultValues={{ title: "first" }} title="编辑">
          <TitleField />
        </FormDrawer>
      );

      rerender(
        <FormDrawer<PostValues> open defaultValues={{ title: "second" }} title="编辑">
          <TitleField />
        </FormDrawer>
      );

      await waitFor(() => {
        expect(screen.getByRole("textbox")).toHaveValue("second");
      });
    });
  });

  describe("content fallback", () => {
    it("renders the empty placeholder when no children are provided", () => {
      render(<FormDrawer<PostValues> open title="编辑" />, { apiClient });

      expect(screen.getByText("请提供表单内容")).toBeInTheDocument();
    });

    it("renders children passed as ReactNode", () => {
      render(
        <FormDrawer<PostValues> open title="编辑">
          <span data-testid="drawer-body">drawer body</span>
        </FormDrawer>,
        { apiClient }
      );

      expect(screen.getByTestId("drawer-body")).toBeInTheDocument();
    });
  });

  describe("formLayout", () => {
    it("renders form items with the horizontal layout by default", () => {
      const item = renderTitleField(apiClient);

      expect(item).toHaveClass("vef-form-item-horizontal");
    });

    it("renders form items with top labels when formLayout requests the vertical layout", () => {
      const item = renderTitleField(apiClient, { layout: "vertical" });

      expect(item).toHaveClass("vef-form-item-vertical");
    });
  });

  describe("submit", () => {
    it("invokes onSubmit with the current form values when submit is clicked", async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();

      render(
        <FormDrawer<PostValues>
          open
          defaultValues={{ title: "draft" }}
          title="编辑"
          onSubmit={onSubmit}
        />,
        { apiClient }
      );

      await user.click(screen.getByRole("button", { name: /提\s*交/ }));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith({ title: "draft" });
      });
    });

    it("invokes mutationFn, fires afterSubmit, and closes when the mutation succeeds", async () => {
      const mutationFn = buildOkMutationFn(apiClient);
      const afterSubmit = vi.fn();
      const onClose = vi.fn();
      const user = userEvent.setup();

      render(
        <FormDrawer<PostValues, PostResponse>
          open
          afterSubmit={afterSubmit}
          defaultValues={{ title: "x" }}
          mutationFn={mutationFn}
          title="编辑"
          onClose={onClose}
        />,
        { apiClient }
      );

      await user.click(screen.getByRole("button", { name: /提\s*交/ }));

      await waitFor(() => {
        expect(afterSubmit).toHaveBeenCalledWith({ title: "x" }, { id: 42 });
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("serializes cleared fields as explicit null while keeping absent fields omitted", async () => {
      interface MergePatchValues {
        title: string | null;
        status: string | null;
        untouched?: string;
      }

      const onSubmit = vi.fn();
      const user = userEvent.setup();

      render(
        <FormDrawer<MergePatchValues>
          open
          defaultValues={{ title: "draft", status: "active" }}
          title="编辑"
          onSubmit={onSubmit}
        >
          {formApi => (
            <>
              <formApi.AppField name="title">
                {field => <field.Input label="标题" />}
              </formApi.AppField>

              <formApi.AppField name="status">
                {field => (
                  <field.Select
                    allowClear
                    label="状态"
                    options={[{ label: "启用", value: "active" }]}
                  />
                )}
              </formApi.AppField>
            </>
          )}
        </FormDrawer>,
        { apiClient }
      );

      await user.clear(screen.getByRole("textbox"));
      const clear = document.querySelector(".vef-select-clear");

      if (!(clear instanceof HTMLElement)) {
        throw new TypeError("select clear button not found");
      }

      await user.click(clear);
      await user.click(screen.getByRole("button", { name: /提\s*交/ }));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledTimes(1);
      });

      const submitted = onSubmit.mock.calls[0]?.[0] as Record<string, unknown>;
      const wireJson = JSON.stringify(submitted);
      expect(JSON.parse(wireJson)).toEqual({
        title: null,
        status: null
      });
      expect("untouched" in submitted).toBe(false);
    });
  });

  describe("reset", () => {
    it("invokes onReset with the default values when the reset button is clicked", async () => {
      const onReset = vi.fn();
      const user = userEvent.setup();

      render(
        <FormDrawer<PostValues>
          open
          defaultValues={{ title: "x" }}
          title="编辑"
          onReset={onReset}
        />,
        { apiClient }
      );

      await user.click(screen.getByRole("button", { name: /重\s*置/ }));

      expect(onReset).toHaveBeenCalledWith({ title: "x" });
    });
  });

  describe("renderActions", () => {
    it("invokes renderActions with the form API and default buttons", () => {
      const renderActions = vi.fn(() => <button data-testid="drawer-action" type="button">Go</button>);

      render(
        <FormDrawer<PostValues>
          open
          renderActions={renderActions}
          title="编辑"
        />,
        { apiClient }
      );

      expect(renderActions).toHaveBeenCalled();
      const [api, defaults] = renderActions.mock.calls[0] as unknown as [
        { reset: () => void },
        { submitButton: unknown; resetButton: unknown }
      ];
      expect(api).toHaveProperty("reset");
      expect(defaults).toHaveProperty("submitButton");
      expect(defaults).toHaveProperty("resetButton");
      expect(screen.getByTestId("drawer-action")).toBeInTheDocument();
    });

    it("renders no footer buttons when renderActions returns null", () => {
      render(
        <FormDrawer<PostValues>
          open
          renderActions={() => null}
          title="编辑"
        />,
        { apiClient }
      );

      expect(screen.queryByRole("button", { name: /提\s*交/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /重\s*置/ })).not.toBeInTheDocument();
    });
  });
});
