import type { Dayjs } from "@vef-framework-react/shared";

import userEvent from "@testing-library/user-event";
import { tryParseDate, tryParseTime } from "@vef-framework-react/shared";

import { render, screen, waitFor } from "../../../test-utils";
import { useForm } from "../use-form";

function requireElement(selector: string, container: ParentNode = document): HTMLElement {
  const element = container.querySelector(selector);

  if (!(element instanceof HTMLElement)) {
    throw new TypeError(`element matching ${selector} not found`);
  }

  return element;
}

describe("form/fields clear semantics", () => {
  describe("SelectField", () => {
    it("clears a single select to null instead of undefined", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "a";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "a" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => (
                  <field.Select
                    allowClear
                    label="状态"
                    options={[
                      { label: "启用", value: "a" },
                      { label: "停用", value: "b" }
                    ]}
                  />
                )}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-select-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("preserves an empty-string option value when selected", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "a";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "a" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => (
                  <field.Select
                    allowClear
                    label="范围"
                    options={[
                      { label: "全部", value: "" },
                      { label: "指定", value: "a" }
                    ]}
                  />
                )}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      render(<Harness />);
      await user.click(screen.getByRole("combobox"));
      await user.click(await screen.findByText("全部"));

      await waitFor(() => {
        expect(currentValue).toBe("");
      });
    });

    it("clears a multiple select to an empty array", async () => {
      const user = userEvent.setup();
      let currentValue: string[] | null | undefined = ["a"];

      function Harness() {
        const form = useForm({
          defaultValues: { value: ["a"] as string[] | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => (
                  <field.Select
                    allowClear
                    label="标签"
                    mode="multiple"
                    options={[
                      { label: "甲", value: "a" },
                      { label: "乙", value: "b" }
                    ]}
                  />
                )}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-select-clear", container));

      await waitFor(() => {
        expect(currentValue).toEqual([]);
      });
    });
  });

  describe("TreeSelectField", () => {
    it("clears a single tree select to null", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "root";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "root" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => (
                  <field.TreeSelect
                    allowClear
                    label="上级分类"
                    treeData={[{ label: "根分类", value: "root" }]}
                  />
                )}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-select-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("clears a multiple tree select to an empty array", async () => {
      const user = userEvent.setup();
      let currentValue: string[] | null | undefined = ["root"];

      function Harness() {
        const form = useForm({
          defaultValues: { value: ["root"] as string[] | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => (
                  <field.TreeSelect
                    allowClear
                    multiple
                    label="分类列表"
                    treeData={[{ label: "根分类", value: "root" }]}
                  />
                )}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-select-clear", container));

      await waitFor(() => {
        expect(currentValue).toEqual([]);
      });
    });
  });

  describe("CascaderField", () => {
    it("clears a single cascader to null", async () => {
      const user = userEvent.setup();
      let currentValue: string[] | null | undefined = ["zj", "hz"];

      function Harness() {
        const form = useForm({
          defaultValues: { value: ["zj", "hz"] as string[] | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => (
                  <field.Cascader
                    allowClear
                    label="地区"
                    options={[
                      {
                        label: "浙江",
                        value: "zj",
                        children: [{ label: "杭州", value: "hz" }]
                      }
                    ]}
                  />
                )}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-select-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });
  });

  describe("DatePickerField", () => {
    it("clears a formatted date picker to null", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "2026-05-01";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "2026-05-01" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.DatePicker allowClear label="日期" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-picker-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("clears a valueAsObject date picker to null", async () => {
      const user = userEvent.setup();
      let currentValue: Dayjs | null | undefined = tryParseDate("2026-05-01");

      function Harness() {
        const form = useForm({
          defaultValues: { value: tryParseDate("2026-05-01") as Dayjs | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.DatePicker allowClear valueAsObject label="日期对象" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-picker-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });
  });

  describe("DateRangePickerField", () => {
    it("clears a formatted date range picker to null", async () => {
      const user = userEvent.setup();
      let currentValue: [string, string] | null | undefined = ["2026-05-01", "2026-05-10"];

      function Harness() {
        const form = useForm({
          defaultValues: {
            value: ["2026-05-01", "2026-05-10"] as [string, string] | null
          }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.DateRangePicker allowClear label="日期区间" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-picker-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("clears a valueAsObject date range picker to null", async () => {
      const user = userEvent.setup();
      let currentValue: [Dayjs, Dayjs] | null | undefined = [
        tryParseDate("2026-05-01")!,
        tryParseDate("2026-05-10")!
      ];

      function Harness() {
        const form = useForm({
          defaultValues: {
            value: [tryParseDate("2026-05-01")!, tryParseDate("2026-05-10")!] as [Dayjs, Dayjs] | null
          }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.DateRangePicker allowClear valueAsObject label="日期对象区间" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-picker-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });
  });

  describe("TimePickerField", () => {
    it("clears a formatted time picker to null", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "09:30:00";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "09:30:00" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.TimePicker allowClear label="时间" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-picker-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("clears a valueAsObject time picker to null", async () => {
      const user = userEvent.setup();
      let currentValue: Dayjs | null | undefined = tryParseTime("09:30:00");

      function Harness() {
        const form = useForm({
          defaultValues: { value: tryParseTime("09:30:00") as Dayjs | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.TimePicker allowClear valueAsObject label="时间对象" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-picker-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });
  });

  describe("TimeRangePickerField", () => {
    it("clears a formatted time range picker to null", async () => {
      const user = userEvent.setup();
      let currentValue: [string, string] | null | undefined = ["09:00:00", "18:00:00"];

      function Harness() {
        const form = useForm({
          defaultValues: {
            value: ["09:00:00", "18:00:00"] as [string, string] | null
          }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.TimeRangePicker allowClear label="时间区间" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-picker-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("clears a valueAsObject time range picker to null", async () => {
      const user = userEvent.setup();
      let currentValue: [Dayjs, Dayjs] | null | undefined = [
        tryParseTime("09:00:00")!,
        tryParseTime("18:00:00")!
      ];

      function Harness() {
        const form = useForm({
          defaultValues: {
            value: [tryParseTime("09:00:00")!, tryParseTime("18:00:00")!] as [Dayjs, Dayjs] | null
          }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.TimeRangePicker allowClear valueAsObject label="时间对象区间" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-picker-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });
  });

  describe("InputNumberField", () => {
    it("clears to null when the numeric input is emptied", async () => {
      const user = userEvent.setup();
      let currentValue: number | null | undefined = 42;

      function Harness() {
        const form = useForm({
          defaultValues: { value: 42 as number | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.InputNumber label="排序" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      render(<Harness />);
      await user.clear(screen.getByRole("spinbutton"));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("preserves 0 when zero is entered", async () => {
      const user = userEvent.setup();
      let currentValue: number | null | undefined = 42;

      function Harness() {
        const form = useForm({
          defaultValues: { value: 42 as number | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.InputNumber label="排序" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      render(<Harness />);
      const input = screen.getByRole("spinbutton");
      await user.clear(input);
      await user.type(input, "0");

      await waitFor(() => {
        expect(currentValue).toBe(0);
      });
    });
  });

  describe("AutoCompleteField", () => {
    it("clears to null by default when allowClear is clicked", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "alpha";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "alpha" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => (
                  <field.AutoComplete
                    allowClear
                    label="编码"
                    options={[{ value: "alpha" }]}
                  />
                )}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-select-clear", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("clears to empty string when preserveEmptyString is true", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "alpha";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "alpha" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => (
                  <field.AutoComplete
                    allowClear
                    preserveEmptyString
                    label="编码"
                    options={[{ value: "alpha" }]}
                  />
                )}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-select-clear", container));

      await waitFor(() => {
        expect(currentValue).toBe("");
      });
    });
  });

  describe("ColorPickerField", () => {
    it("clears to null when allowClear is triggered", async () => {
      const user = userEvent.setup();
      let currentValue: unknown = "#1677ff";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "#1677ff" as unknown }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.ColorPicker allowClear label="主题色" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.click(requireElement(".vef-color-picker-trigger", container));
      await user.click(requireElement(".vef-color-picker-clear"));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });
  });

  describe("MentionsField", () => {
    it("clears to null by default when text is deleted", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "hello";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "hello" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.Mentions label="提及" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      render(<Harness />);
      await user.clear(screen.getByRole("textbox"));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("clears to empty string when preserveEmptyString is true", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "hello";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "hello" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.Mentions preserveEmptyString label="提及" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      render(<Harness />);
      await user.clear(screen.getByRole("textbox"));

      await waitFor(() => {
        expect(currentValue).toBe("");
      });
    });
  });

  describe("text controls", () => {
    it("clears InputField to null by default", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "hello";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "hello" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.Input label="名称" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      render(<Harness />);
      await user.clear(screen.getByRole("textbox"));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("clears TextAreaField to null by default", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "remark";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "remark" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.TextArea label="备注" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      render(<Harness />);
      await user.clear(screen.getByRole("textbox"));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });

    it("clears PasswordField to null by default", async () => {
      const user = userEvent.setup();
      let currentValue: string | null | undefined = "secret";

      function Harness() {
        const form = useForm({
          defaultValues: { value: "secret" as string | null }
        });

        return (
          <form.AppForm>
            <form.Form component="div">
              <form.AppField
                name="value"
                listeners={{
                  onChange: ({ value }) => {
                    currentValue = value;
                  }
                }}
              >
                {field => <field.Password label="密钥" />}
              </form.AppField>
            </form.Form>
          </form.AppForm>
        );
      }

      const { container } = render(<Harness />);
      await user.clear(requireElement("input[type='password']", container));

      await waitFor(() => {
        expect(currentValue).toBeNull();
      });
    });
  });
});
