import type { Dayjs } from "@vef-framework-react/shared";
import type { ReactElement } from "react";

import type { FieldOptionSource, FormDataSource, FormField } from "../../types";

import { css } from "@emotion/react";
import { DatePicker, Input, InputNumber, SearchableSelect, Segmented } from "@vef-framework-react/components";
import {
  DEFAULT_DATETIME_FORMAT,
  formatDateByGranularity,
  getDateGranularityFormat,
  tryParseDate,
  tryParseDateByGranularity
} from "@vef-framework-react/shared";

import {
  indexOptionsByValue,
  resolveStaticFieldOptions,
  toTopLevelOptions
} from "../../engine/options";
import { antdPickerForGranularity } from "../../engine/schema/date-granularity";
import {
  filterOptionByLabelOrDescription,
  renderSelectOption
} from "../../render/parts/option-content";
import { OptionTreeSelect } from "../../render/parts/option-tree-select";
import { coerceToString } from "./entries/coerce";
import { booleanValueLabels } from "./entries/linkage/condition-value";

const fullWidth = { width: "100%" } as const;

const segmentedCss = css({
  alignSelf: "flex-start"
});

const EMPTY_RANGE: string[] = [];

export type PrimitiveLiteralType = "string" | "number" | "boolean";

/**
 * Initial empty literal value matched to a primitive parameter type when no
 * target `FormField` is present (for example, API catalog parameter defaults).
 */
export function defaultLiteralValueForType(literalType: PrimitiveLiteralType | undefined): unknown {
  if (literalType === "boolean") {
    return false;
  }

  return "";
}

/**
 * Initial empty literal value matched to a target field's native shape when
 * seeding a brand-new assignment for that field.
 */
export function defaultLiteralValueForField(
  field: FormField | undefined,
  literalType?: PrimitiveLiteralType
): unknown {
  if (field === undefined) {
    return defaultLiteralValueForType(literalType);
  }

  if (field.type === "switch" || field.type === "checkbox") {
    return false;
  }

  if (
    field.type === "multi-select"
    || field.type === "tree-multi-select"
    || field.type === "checkbox-group"
    || field.type === "daterange"
  ) {
    return [];
  }

  return "";
}

function parseNumberLiteral(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();

    if (trimmed.length === 0) {
      return null;
    }

    const parsed = Number(trimmed);

    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function parseRangeLiteral(value: unknown, granularity: "year" | "quarter" | "month" | "day"): [Dayjs, Dayjs] | null {
  if (!Array.isArray(value) || value.length !== 2) {
    return null;
  }

  const start = tryParseDateByGranularity(String(value[0]), granularity);
  const end = tryParseDateByGranularity(String(value[1]), granularity);

  return start && end ? [start, end] : null;
}

export interface TypedLiteralInputProps {
  field?: FormField;
  /**
   * Primitive literal type used when no target `field` is provided (defaults to
   * `"string"`). Allows standalone surfaces such as the form API catalog editor
   * to produce typed number or boolean JSON literals.
   */
  literalType?: PrimitiveLiteralType;
  dataSources?: readonly FormDataSource[];
  placeholder?: string;
  value: unknown;
  onChange: (value: unknown) => void;
}

/**
 * Target-aware literal value editor used by `set_fields` and `assign`: renders
 * the native input matching the target control (number, switch / checkbox, date / datetime
 * / daterange respecting granularity, single / multi static option select)
 * instead of a bare textbox for every field type.
 */
export function TypedLiteralInput({
  dataSources,
  field,
  literalType,
  onChange,
  placeholder = "写入的值",
  value
}: TypedLiteralInputProps): ReactElement {
  if (field === undefined) {
    if (literalType === "number") {
      return (
        <InputNumber
          placeholder={placeholder}
          style={fullWidth}
          value={parseNumberLiteral(value)}
          onChange={next => onChange(typeof next === "number" && Number.isFinite(next) ? next : "")}
        />
      );
    }

    if (literalType === "boolean") {
      const checked = value === true || value === "true" || value === 1 || value === "1";

      return (
        <Segmented
          css={segmentedCss}
          value={checked ? "true" : "false"}
          options={[
            { value: "true", label: "是" },
            { value: "false", label: "否" }
          ]}
          onChange={next => onChange(next === "true")}
        />
      );
    }

    return (
      <Input
        placeholder={placeholder}
        style={fullWidth}
        value={coerceToString(value)}
        onChange={event => onChange(event.target.value)}
      />
    );
  }

  const booleanLabels = booleanValueLabels(field);

  if (booleanLabels !== undefined) {
    return <BooleanLiteralInput {...booleanLabels} value={value} onChange={onChange} />;
  }

  switch (field.type) {
    case "number": {
      return (
        <InputNumber
          max={field.max}
          min={field.min}
          placeholder={placeholder}
          precision={field.precision}
          step={field.step}
          style={fullWidth}
          value={parseNumberLiteral(value)}
          onChange={next => onChange(typeof next === "number" && Number.isFinite(next) ? next : "")}
        />
      );
    }

    case "date": {
      const granularity = field.granularity ?? "day";
      const format = getDateGranularityFormat(granularity);
      const parsed = typeof value === "string" && value.length > 0
        ? tryParseDateByGranularity(value, granularity)
        : null;

      return (
        <DatePicker
          allowClear
          format={format}
          picker={antdPickerForGranularity(granularity)}
          placeholder="选择日期"
          style={fullWidth}
          value={parsed}
          onChange={date => onChange(date ? formatDateByGranularity(date, granularity) : "")}
        />
      );
    }

    case "datetime": {
      const parsed = typeof value === "string" && value.length > 0 ? tryParseDate(value) : null;

      return (
        <DatePicker
          allowClear
          showTime
          format={DEFAULT_DATETIME_FORMAT}
          placeholder="选择日期时间"
          style={fullWidth}
          value={parsed}
          onChange={(_date, dateString) => onChange(typeof dateString === "string" ? dateString : "")}
        />
      );
    }

    case "daterange": {
      const granularity = field.granularity ?? "day";
      const format = getDateGranularityFormat(granularity);

      return (
        <DatePicker.RangePicker
          allowClear
          format={format}
          picker={antdPickerForGranularity(granularity)}
          style={fullWidth}
          value={parseRangeLiteral(value, granularity)}
          onChange={dates => onChange(
            dates?.[0] && dates[1]
              ? [formatDateByGranularity(dates[0], granularity), formatDateByGranularity(dates[1], granularity)]
              : EMPTY_RANGE
          )}
        />
      );
    }

    case "select": {
      return renderSingleOptionLiteral(field.dataSource, dataSources, value, onChange);
    }

    case "radio": {
      return renderSingleOptionLiteral(field.dataSource, dataSources, value, onChange);
    }

    case "multi-select": {
      return renderMultiOptionLiteral(field.dataSource, dataSources, value, onChange);
    }

    case "tree-select": {
      return renderSingleTreeLiteral(field.dataSource, dataSources, field.leafOnly === true, value, onChange);
    }

    case "tree-multi-select": {
      return renderMultiTreeLiteral(field.dataSource, dataSources, field.leafOnly === true, value, onChange);
    }

    case "checkbox-group": {
      return renderMultiOptionLiteral(field.dataSource, dataSources, value, onChange);
    }

    default: {
      return (
        <Input
          placeholder={placeholder}
          style={fullWidth}
          value={coerceToString(value)}
          onChange={event => onChange(event.target.value)}
        />
      );
    }
  }
}

export interface ConditionValueInputProps {
  dataSources?: readonly FormDataSource[];
  /**
   * The condition's source field; absent for a context slot, a step output or
   * a key the scope does not hold.
   */
  field?: FormField;
  placeholder?: string;
  value: unknown;
  onChange: (next: unknown) => void;
}

/**
 * The comparison value of a linkage condition, shaped by its source field so
 * the designer picks what the field can hold instead of typing its raw form:
 * a boolean in its field's words (已勾选 / 未勾选, a switch's on / off text),
 * one option for a selection — a multi-value field is matched an option at a
 * time (`contains`) — and a number for a number. Any other source compares as
 * text.
 */
export function ConditionValueInput({
  dataSources,
  field,
  onChange,
  placeholder = "比较值",
  value
}: ConditionValueInputProps): ReactElement {
  const booleanLabels = booleanValueLabels(field);

  if (booleanLabels !== undefined) {
    return <BooleanConditionValue {...booleanLabels} value={value} onChange={onChange} />;
  }

  switch (field?.type) {
    case "select": {
      return renderSingleOptionLiteral(field.dataSource, dataSources, value, onChange);
    }

    case "radio": {
      return renderSingleOptionLiteral(field.dataSource, dataSources, value, onChange);
    }

    case "multi-select": {
      return renderSingleOptionLiteral(field.dataSource, dataSources, value, onChange);
    }

    case "checkbox-group": {
      return renderSingleOptionLiteral(field.dataSource, dataSources, value, onChange);
    }

    case "tree-select": {
      return renderSingleTreeLiteral(field.dataSource, dataSources, field.leafOnly === true, value, onChange);
    }

    case "tree-multi-select": {
      return renderSingleTreeLiteral(field.dataSource, dataSources, field.leafOnly === true, value, onChange);
    }

    case "number": {
      return (
        <InputNumber
          placeholder={placeholder}
          style={fullWidth}
          value={parseNumberLiteral(value)}
          onChange={next => onChange(typeof next === "number" && Number.isFinite(next) ? next : "")}
        />
      );
    }

    default: {
      return (
        <Input
          placeholder={placeholder}
          style={fullWidth}
          value={coerceToString(value)}
          onChange={event => onChange(event.target.value)}
        />
      );
    }
  }
}

/**
 * A boolean comparison value. Unlike {@link BooleanLiteralInput}, it shows no
 * answer until one is chosen: a condition seeded with an empty value must not
 * look as if it compares against 未勾选 when it compares against nothing.
 */
function BooleanConditionValue({
  falseLabel,
  onChange,
  trueLabel,
  value
}: BooleanLiteralInputProps): ReactElement {
  const selected = value === true || value === "true"
    ? "true"
    : value === false || value === "false" ? "false" : undefined;

  return (
    <SearchableSelect
      placeholder="选择比较值"
      style={fullWidth}
      value={selected}
      options={[
        { value: "true", label: trueLabel },
        { value: "false", label: falseLabel }
      ]}
      onChange={next => onChange(next === "true")}
    />
  );
}

interface BooleanLiteralInputProps {
  falseLabel: string;
  trueLabel: string;
  value: unknown;
  onChange: (next: boolean) => void;
}

/**
 * A two-way choice for a boolean target (switch / checkbox), reading the
 * loosely typed literals a hand-written schema may carry (`"true"`, `1`).
 */
function BooleanLiteralInput({
  falseLabel,
  onChange,
  trueLabel,
  value
}: BooleanLiteralInputProps): ReactElement {
  const checked = value === true || value === "true" || value === 1 || value === "1";

  return (
    <Segmented
      css={segmentedCss}
      value={checked ? "true" : "false"}
      options={[
        { value: "true", label: trueLabel },
        { value: "false", label: falseLabel }
      ]}
      onChange={next => onChange(next === "true")}
    />
  );
}

function renderSingleOptionLiteral(
  source: FieldOptionSource | undefined,
  dataSources: readonly FormDataSource[] | undefined,
  value: unknown,
  onChange: (next: unknown) => void
): ReactElement {
  const rawStaticOptions = resolveStaticFieldOptions(source, dataSources);
  const staticOptions = rawStaticOptions === undefined ? undefined : toTopLevelOptions(rawStaticOptions);

  if (staticOptions !== undefined) {
    const hasCurrent = (typeof value === "string" && value.length > 0) || typeof value === "number";
    const matched = hasCurrent
      ? staticOptions.find(option => String(option.value) === String(value))
      : undefined;
    const selectOptions = hasCurrent && matched === undefined
      ? [...staticOptions, { label: `${String(value)}（非静态选项）`, value }]
      : staticOptions;

    return (
      <SearchableSelect
        allowClear
        optionRender={renderSelectOption}
        options={selectOptions}
        placeholder="选择选项值"
        showSearch={{ filterOption: filterOptionByLabelOrDescription }}
        style={fullWidth}
        value={hasCurrent ? (matched?.value ?? value) : undefined}
        onChange={next => onChange(next ?? "")}
      />
    );
  }

  return (
    <Input
      placeholder="输入选项值"
      style={fullWidth}
      value={coerceToString(value)}
      onChange={event => onChange(event.target.value)}
    />
  );
}

function renderMultiOptionLiteral(
  source: FieldOptionSource | undefined,
  dataSources: readonly FormDataSource[] | undefined,
  value: unknown,
  onChange: (next: unknown) => void
): ReactElement {
  const rawStaticOptions = resolveStaticFieldOptions(source, dataSources);
  const staticOptions = rawStaticOptions === undefined ? undefined : toTopLevelOptions(rawStaticOptions);
  const arrayValue = Array.isArray(value)
    ? value.filter((item): item is string | number => typeof item === "string" || typeof item === "number")
    : [];

  if (staticOptions !== undefined) {
    return (
      <SearchableSelect
        allowClear
        mode="multiple"
        optionRender={renderSelectOption}
        options={staticOptions}
        placeholder="选择选项值"
        showSearch={{ filterOption: filterOptionByLabelOrDescription }}
        style={fullWidth}
        value={arrayValue}
        onChange={next => onChange(Array.isArray(next) ? next : [])}
      />
    );
  }

  return (
    <SearchableSelect
      allowClear
      mode="tags"
      placeholder="输入选项值并回车"
      style={fullWidth}
      value={arrayValue.map(String)}
      onChange={next => onChange(Array.isArray(next) ? next : [])}
    />
  );
}

function renderSingleTreeLiteral(
  source: FieldOptionSource | undefined,
  dataSources: readonly FormDataSource[] | undefined,
  leafOnly: boolean,
  value: unknown,
  onChange: (next: unknown) => void
): ReactElement {
  const staticOptions = resolveStaticFieldOptions(source, dataSources);

  if (staticOptions !== undefined) {
    const hasCurrent = (typeof value === "string" && value.length > 0) || typeof value === "number";
    const matchedValue = hasCurrent
      ? indexOptionsByValue(staticOptions).keys().find(key => String(key) === String(value))
      : undefined;

    return (
      <OptionTreeSelect
        allowClear
        showSearch
        leafOnly={leafOnly}
        options={staticOptions}
        placeholder="选择选项值"
        value={hasCurrent ? (matchedValue ?? value) : undefined}
        onChange={next => onChange(next ?? "")}
      />
    );
  }

  return (
    <Input
      placeholder="输入选项值"
      style={fullWidth}
      value={coerceToString(value)}
      onChange={event => onChange(event.target.value)}
    />
  );
}

function renderMultiTreeLiteral(
  source: FieldOptionSource | undefined,
  dataSources: readonly FormDataSource[] | undefined,
  leafOnly: boolean,
  value: unknown,
  onChange: (next: unknown) => void
): ReactElement {
  const staticOptions = resolveStaticFieldOptions(source, dataSources);
  const arrayValue = Array.isArray(value)
    ? value.filter((item): item is string | number => typeof item === "string" || typeof item === "number")
    : [];

  if (staticOptions !== undefined) {
    return (
      <OptionTreeSelect
        allowClear
        multiple
        showSearch
        leafOnly={leafOnly}
        options={staticOptions}
        placeholder="选择选项值"
        value={arrayValue}
        onChange={onChange}
      />
    );
  }

  return (
    <SearchableSelect
      allowClear
      mode="tags"
      placeholder="输入选项值并回车"
      style={fullWidth}
      value={arrayValue.map(String)}
      onChange={next => onChange(Array.isArray(next) ? next : [])}
    />
  );
}
