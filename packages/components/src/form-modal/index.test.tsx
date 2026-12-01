import type { ApiClient, ApiResult, HttpClient } from "@vef-framework-react/core";
import type { ReactNode } from "react";

import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestApiClient, render, screen, waitFor } from "../../test-utils";
import { useFormContext } from "../form";
import { FormModal } from "./index";

interface PostValues {
  title: string;
}

interface PostResponse {
  id: number;
}

const RESPONSE_OK: ApiResult<PostResponse> = {
  code: 0,
  message: "ok",
  data: { id: 99 }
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
    <FormModal<PostValues> open defaultValues={{ title: "" }} formLayout={formLayout} title="新建">
      {formApi => (
        <formApi.AppField name="title">
          {field => <field.Input label="标题" />}
        </formApi.AppField>
      )}
    </FormModal>,
    { apiClient }
  );

  return screen.getByText("标题").closest(".vef-form-item");
}

describe("form-modal/FormModal", () => {
  let apiClient: ApiClient;

  beforeEach(() => {
    apiClient = createTestApiClient();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("visibility", () => {
    it("renders the dialog with the provided title when open is true", () => {
      render(<FormModal<PostValues> open title="新建文章" />, { apiClient });

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByText("新建文章")).toBeInTheDocument();
    });

    it("does not render the dialog when open is false", () => {
      render(<FormModal<PostValues> title="新建文章" />, { apiClient });

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  describe("close", () => {
    it("invokes onClose when the close button is clicked", async () => {
      const onClose = vi.fn();
      const user = userEvent.setup();

      render(
        <FormModal<PostValues>
          open
          defaultValues={{ title: "x" }}
          title="新建"
          onClose={onClose}
        />,
        { apiClient }
      );

      await user.click(screen.getByRole("button", { name: /close/i }));

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("resets the form when closed so the next open starts from the new defaultValues", async () => {
      const user = userEvent.setup();

      const { rerender } = render(
        <FormModal<PostValues> open defaultValues={{ title: "first" }} title="新建">
          <TitleField />
        </FormModal>,
        { apiClient }
      );

      const input = screen.getByRole("textbox");
      expect(input).toHaveValue("first");

      await user.clear(input);
      await user.type(input, "edited");

      rerender(
        <FormModal<PostValues> defaultValues={{ title: "first" }} title="新建">
          <TitleField />
        </FormModal>
      );

      rerender(
        <FormModal<PostValues> open defaultValues={{ title: "second" }} title="新建">
          <TitleField />
        </FormModal>
      );

      await waitFor(() => {
        expect(screen.getByRole("textbox")).toHaveValue("second");
      });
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

  describe("content fallback", () => {
    it("renders the empty placeholder when no children are provided", () => {
      render(<FormModal<PostValues> open title="新建" />, { apiClient });

      expect(screen.getByText("请提供表单内容")).toBeInTheDocument();
    });

    it("renders children passed as ReactNode", () => {
      render(
        <FormModal<PostValues> open title="新建">
          <span data-testid="custom-body">自定义内容</span>
        </FormModal>,
        { apiClient }
      );

      expect(screen.getByTestId("custom-body")).toBeInTheDocument();
    });

    it("invokes children rendered as a function with the form API", () => {
      const renderChildren = vi.fn(() => <span data-testid="fn-body">via fn</span>);

      render(
        <FormModal<PostValues> open title="新建">
          {renderChildren}
        </FormModal>,
        { apiClient }
      );

      expect(renderChildren).toHaveBeenCalled();
      const [formApi] = renderChildren.mock.calls[0] as unknown as [
        { AppForm: unknown; reset: unknown }
      ];
      expect(formApi).toHaveProperty("AppForm");
      expect(formApi).toHaveProperty("reset");
      expect(screen.getByTestId("fn-body")).toBeInTheDocument();
    });
  });

  describe("submit", () => {
    it("invokes onSubmit with the current form values when submit is clicked", async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();

      render(
        <FormModal<PostValues>
          open
          defaultValues={{ title: "hello" }}
          title="新建"
          onSubmit={onSubmit}
        />,
        { apiClient }
      );

      await user.click(screen.getByRole("button", { name: /提\s*交/ }));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith({ title: "hello" });
      });
    });

    it("transforms values via beforeSubmit before delivering them to onSubmit", async () => {
      const onSubmit = vi.fn();
      const beforeSubmit = vi.fn((values: PostValues) => {
        return {
          ...values,
          title: `[edited] ${values.title}`
        };
      });
      const user = userEvent.setup();

      render(
        <FormModal<PostValues>
          open
          beforeSubmit={beforeSubmit}
          defaultValues={{ title: "raw" }}
          title="新建"
          onSubmit={onSubmit}
        />,
        { apiClient }
      );

      await user.click(screen.getByRole("button", { name: /提\s*交/ }));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith({ title: "[edited] raw" });
      });
    });

    it("invokes mutationFn, fires afterSubmit, and closes when the mutation succeeds", async () => {
      const mutationFn = buildOkMutationFn(apiClient);
      const afterSubmit = vi.fn();
      const onClose = vi.fn();
      const user = userEvent.setup();

      render(
        <FormModal<PostValues, PostResponse>
          open
          afterSubmit={afterSubmit}
          defaultValues={{ title: "x" }}
          mutationFn={mutationFn}
          title="新建"
          onClose={onClose}
        />,
        { apiClient }
      );

      await user.click(screen.getByRole("button", { name: /提\s*交/ }));

      await waitFor(() => {
        expect(afterSubmit).toHaveBeenCalledWith({ title: "x" }, { id: 99 });
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes the modal automatically when neither onSubmit nor mutationFn is configured", async () => {
      const onClose = vi.fn();
      const user = userEvent.setup();

      render(
        <FormModal<PostValues>
          open
          defaultValues={{ title: "x" }}
          title="新建"
          onClose={onClose}
        />,
        { apiClient }
      );

      await user.click(screen.getByRole("button", { name: /提\s*交/ }));

      await waitFor(() => {
        expect(onClose).toHaveBeenCalledTimes(1);
      });
    });

    it("serializes cleared fields as explicit null alongside falsy zero and boolean values", async () => {
      interface MergePatchValues {
        title: string | null;
        category: string | null;
        sort: number | null;
        enabled: boolean;
        untouched?: string;
      }

      const onSubmit = vi.fn();
      const user = userEvent.setup();

      render(
        <FormModal<MergePatchValues>
          open
          title="编辑"
          defaultValues={{
            title: "draft",
            category: "news",
            sort: 5,
            enabled: true
          }}
          onSubmit={onSubmit}
        >
          {formApi => (
            <>
              <formApi.AppField name="title">
                {field => <field.Input label="标题" />}
              </formApi.AppField>

              <formApi.AppField name="category">
                {field => (
                  <field.Select
                    allowClear
                    label="分类"
                    options={[{ label: "新闻", value: "news" }]}
                  />
                )}
              </formApi.AppField>

              <formApi.AppField name="sort">
                {field => <field.InputNumber label="排序" />}
              </formApi.AppField>

              <formApi.AppField name="enabled">
                {field => <field.Bool label="启用" />}
              </formApi.AppField>
            </>
          )}
        </FormModal>,
        { apiClient }
      );

      await user.clear(screen.getByRole("textbox"));
      const clear = document.querySelector(".vef-select-clear");

      if (!(clear instanceof HTMLElement)) {
        throw new TypeError("select clear button not found");
      }

      await user.click(clear);

      const spinbutton = screen.getByRole("spinbutton");
      await user.clear(spinbutton);
      await user.type(spinbutton, "0");

      await user.click(screen.getByRole("switch"));
      await user.click(screen.getByRole("button", { name: /提\s*交/ }));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledTimes(1);
      });

      const submitted = onSubmit.mock.calls[0]?.[0] as Record<string, unknown>;
      const wireJson = JSON.stringify(submitted);
      expect(JSON.parse(wireJson)).toEqual({
        title: null,
        category: null,
        sort: 0,
        enabled: false
      });
      expect("untouched" in submitted).toBe(false);
    });
  });

  describe("reset", () => {
    it("invokes onReset with the default values when the reset button is clicked", async () => {
      const onReset = vi.fn();
      const user = userEvent.setup();

      render(
        <FormModal<PostValues>
          open
          defaultValues={{ title: "x" }}
          title="新建"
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
      const renderActions = vi.fn(() => <button data-testid="custom-action" type="button">Go</button>);

      render(
        <FormModal<PostValues>
          open
          renderActions={renderActions}
          title="新建"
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
      expect(screen.getByTestId("custom-action")).toBeInTheDocument();
    });

    it("renders no footer buttons when renderActions returns null", () => {
      render(
        <FormModal<PostValues>
          open
          renderActions={() => null}
          title="新建"
        />,
        { apiClient }
      );

      expect(screen.queryByRole("button", { name: /提\s*交/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /重\s*置/ })).not.toBeInTheDocument();
    });
  });
});
