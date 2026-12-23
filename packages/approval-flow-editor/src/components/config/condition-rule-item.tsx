import type { FC } from "react";

import type { AggregateKind, ConditionDefinition, ConditionOperator, PrincipalKind } from "../../types";

import { css } from "@emotion/react";
import { Button, DatePicker, globalCssVars, Input, InputNumber, SearchableSelect } from "@vef-framework-react/components";
import {
  DEFAULT_DATETIME_FORMAT,
  formatDate,
  formatDateByGranularity,
  getDateGranularityFormat,
  tryParseDate,
  tryParseDateByGranularity
} from "@vef-framework-react/shared";
import { XIcon } from "lucide-react";
import { useMemo } from "react";

import { useEditorPlugins } from "../../plugins";
import { AGGREGATE_LABELS, getOperatorsForField, LIST_VALUE_OPERATORS, NO_VALUE_OPERATORS, OPERATOR_LABELS } from "../../shared/condition-operators";
import { conditionSubjectOptions, subjectOptionValue } from "../../shared/condition-subjects";
import { AGGREGATE_KINDS, AGGREGATE_OPERATORS } from "../../types";
import { PrincipalPicker } from "./principal-picker";

const FULL_WIDTH_STYLE = { width: "100%" } as const;

/**
 * The principal a built-in subject holds, so its value can be picked instead
 * of typed. Since the engine owns these subjects' values, a host cannot make
 * them selectable through `globalSubjects` (the collision is dropped) — the
 * `pickers` it already wires for assignee selection answers it instead, with
 * no extra registration and no second copy of the option list.
 */
const BUILT_IN_SUBJECT_PRINCIPALS: Record<string, PrincipalKind> = {
  applicantId: "user",
  applicantDepartmentId: "department"
};

/**
 * Operators that compare a whole identifier, which is all a picker can supply.
 * Substring operators keep the free-text input: an id chosen from a picker is
 * complete, so `contains` over one would silently degenerate to `eq`.
 */
const IDENTITY_OPERATORS = new Set<ConditionOperator>(["eq", "ne", "in", "not_in"]);

/**
 * The two answers of a boolean field. antd's Select keys options by string or
 * number, so the choice travels as text and is stored as a real boolean.
 */
const BOOLEAN_VALUE_OPTIONS = [
  { label: "是", value: "true" },
  { label: "否", value: "false" }
];

/**
 * Coerce a heterogeneous option value to a Select-compatible primitive.
 */
function asSelectValue(value: unknown): string | number {
  return typeof value === "string" || typeof value === "number" ? value : String(value);
}

/**
 * Narrow a heterogeneous condition value to a string for text/select/date inputs.
 */
function asStringValue(value: unknown): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  return typeof value === "string" ? value : String(value);
}

/**
 * Narrow a heterogeneous condition value to a number for numeric inputs.
 */
function asNumberValue(value: unknown): number | undefined {
  if (typeof value === "number") {
    return value;
  }

  if (value === null || value === undefined) {
    return undefined;
  }

  const parsed = Number(value);

  return Number.isNaN(parsed) ? undefined : parsed;
}

/**
 * One non-wrapping row: subject, [aggregate, column,] operator, value, remove.
 * The fixed-width selectors hold short vocabularies; the subject, column and
 * value share what they leave (3 : 2 : 4), so rules in a group line their
 * columns up and a long label ellipsizes instead of pushing the row wider.
 */
const ruleRowStyle = css({
  display: "flex",
  gap: 6,
  alignItems: "flex-start"
});

const subjectSelectStyle = css({
  flex: "3 1 0",
  minWidth: 0
});

const aggregateSelectStyle = css({
  flex: "0 0 96px"
});

const columnSelectStyle = css({
  flex: "2 1 0",
  minWidth: 0
});

const operatorSelectStyle = css({
  flex: "0 0 112px"
});

// A column flex container stretches whatever editor lands here — an inline
// Select as much as a host picker — to the slot's full width. The slot stays
// mounted while empty, so choosing an operator never shifts the row.
const valueSlotStyle = css({
  flex: "4 1 0",
  minWidth: 0,
  display: "flex",
  flexDirection: "column"
});

const expressionInputStyle = css({
  flex: 1,
  minWidth: 0
});

const expressionPrefixStyle = css({
  color: globalCssVars.colorTextTertiary
});

const deleteButtonStyle = css({
  flexShrink: 0,
  width: 32,
  height: 32,
  padding: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: globalCssVars.borderRadius,
  color: globalCssVars.colorTextQuaternary,
  transition: "all 0.2s",

  "&:not(:disabled):hover": {
    color: globalCssVars.colorErrorText,
    background: globalCssVars.colorErrorBg
  }
});

interface ConditionRuleItemProps {
  condition: ConditionDefinition;
  readonly: boolean;
  onChange: (condition: ConditionDefinition) => void;
  onRemove: () => void;
}

export const ConditionRuleItem: FC<ConditionRuleItemProps> = ({
  condition,
  readonly,
  onChange,
  onRemove
}) => {
  const { formFields, globalSubjects } = useEditorPlugins();
  const subjectOptions = useMemo(() => conditionSubjectOptions(formFields, globalSubjects), [formFields, globalSubjects]);

  const removeButton = (
    <Button
      aria-label="删除条件"
      css={deleteButtonStyle}
      disabled={readonly}
      type="text"
      onClick={onRemove}
    >
      <XIcon size={14} />
    </Button>
  );

  // A group may mix field and expression conditions — the engine evaluates
  // both and the wire format allows it — so an expression rule is edited in
  // place as its source rather than misread as an unfilled field rule.
  if (condition.kind === "expression") {
    return (
      <div css={ruleRowStyle}>
        <Input
          aria-label="条件表达式"
          css={expressionInputStyle}
          disabled={readonly}
          placeholder="请输入条件表达式"
          prefix={<span css={expressionPrefixStyle}>表达式</span>}
          value={condition.expression}
          onChange={event => onChange({ ...condition, expression: event.currentTarget.value })}
        />

        {removeButton}
      </div>
    );
  }

  const selectedValue = condition.subject ? subjectOptionValue(condition.subject, condition.aggregate !== undefined) : undefined;
  const selectedField = subjectOptions.find(option => option.value === selectedValue)?.field;
  // A table subject always compares through an aggregate: the fold yields
  // one number, so the operator set narrows to the numeric comparisons and
  // the value input is always numeric.
  const isTableSubject = selectedField?.kind === "table";
  const numericColumns = isTableSubject
    ? (selectedField?.columns ?? []).filter(column => column.kind === "number")
    : [];
  const needsColumn = isTableSubject && condition.aggregate !== "count";
  const operators = isTableSubject
    ? [...AGGREGATE_OPERATORS]
    : selectedField
      ? getOperatorsForField(selectedField)
      : [];
  const isNoValue = !isTableSubject && (NO_VALUE_OPERATORS as readonly string[]).includes(condition.operator);
  const takesListValue = !isTableSubject && (LIST_VALUE_OPERATORS as readonly string[]).includes(condition.operator);

  const handleFieldChange = (value: string) => {
    const nextField = subjectOptions.find(option => option.value === value)!.field;

    onChange({
      ...condition,
      subject: nextField.key,
      // Selecting a table defaults to the column-free count so the rule is
      // immediately well-formed; scalar subjects carry no aggregate.
      aggregate: nextField.kind === "table" ? "count" : undefined,
      column: undefined,
      operator: "",
      value: undefined
    });
  };

  const handleAggregateChange = (aggregate: AggregateKind) => {
    onChange({
      ...condition,
      aggregate,
      // count folds rows; a stale column from sum/avg must not linger.
      column: aggregate === "count" ? undefined : condition.column
    });
  };

  const handleOperatorChange = (op: ConditionOperator) => {
    const nextValue = NO_VALUE_OPERATORS.includes(op) ? undefined : condition.value;
    onChange({
      ...condition,
      operator: op,
      value: nextValue
    });
  };

  const renderValueInput = () => {
    if (isNoValue || !selectedField || !condition.operator) {
      return null;
    }

    if (isTableSubject) {
      return (
        <InputNumber
          disabled={readonly}
          placeholder="请输入数值"
          style={FULL_WIDTH_STYLE}
          value={asNumberValue(condition.value)}
          onChange={value => onChange({ ...condition, value })}
        />
      );
    }

    const textInput = (
      <Input
        disabled={readonly}
        placeholder="请输入值"
        value={asStringValue(condition.value) ?? ""}
        onChange={event => onChange({ ...condition, value: event.currentTarget.value })}
      />
    );

    // A built-in subject holds a principal id, so it is picked rather than
    // typed — through the same host picker assignee selection uses. A host
    // that wired none falls back to the free-text input rather than the
    // picker's "no plugin" hint, which would leave the rule unfillable.
    const principalKind = BUILT_IN_SUBJECT_PRINCIPALS[selectedField.key];

    if (principalKind && IDENTITY_OPERATORS.has(condition.operator)) {
      const single = asStringValue(condition.value);
      const selected = takesListValue
        ? Array.isArray(condition.value) ? condition.value.map(String) : []
        : single ? [single] : [];

      return (
        <PrincipalPicker
          disabled={readonly}
          fallback={textInput}
          kind={principalKind}
          value={selected}
          // Single-value operators keep the last pick: the picker is a
          // multi-select by contract, so re-picking must replace rather than
          // accumulate a value the engine would compare as one id.
          onChange={ids => onChange({ ...condition, value: takesListValue ? ids : ids.at(-1) })}
        />
      );
    }

    const { kind } = selectedField;

    // Multi-value lists collapse overflowing tags into "+N" so the value slot
    // keeps the row's single-line height.
    if (kind === "select" && selectedField.options) {
      const options = selectedField.options.map(o => {
        return { label: o.label, value: asSelectValue(o.value) };
      });

      if (takesListValue) {
        return (
          <SearchableSelect
            aria-label="条件值"
            disabled={readonly}
            maxTagCount="responsive"
            mode="multiple"
            options={options}
            placeholder="请选择"
            value={Array.isArray(condition.value) ? condition.value : []}
            onChange={value => onChange({ ...condition, value })}
          />
        );
      }

      // Covers both single-select eq/ne and multi-select contains/not_contains
      // (one option value), preserving numeric option values via asSelectValue.
      return (
        <SearchableSelect
          aria-label="条件值"
          disabled={readonly}
          options={options}
          placeholder="请选择"
          value={condition.value === null || condition.value === undefined ? undefined : asSelectValue(condition.value)}
          onChange={value => onChange({ ...condition, value })}
        />
      );
    }

    if (takesListValue) {
      return (
        <SearchableSelect
          aria-label="条件值"
          disabled={readonly}
          maxTagCount="responsive"
          mode="tags"
          placeholder="输入后回车添加"
          value={Array.isArray(condition.value) ? condition.value : []}
          onChange={value => onChange({ ...condition, value })}
        />
      );
    }

    if (kind === "boolean") {
      return (
        <SearchableSelect
          aria-label="条件值"
          disabled={readonly}
          options={BOOLEAN_VALUE_OPTIONS}
          placeholder="请选择"
          value={typeof condition.value === "boolean" ? String(condition.value) : undefined}
          onChange={value => onChange({ ...condition, value: value === "true" })}
        />
      );
    }

    if (kind === "number") {
      return (
        <InputNumber
          disabled={readonly}
          placeholder="请输入数值"
          style={FULL_WIDTH_STYLE}
          value={asNumberValue(condition.value)}
          onChange={value => onChange({ ...condition, value })}
        />
      );
    }

    if (kind === "date") {
      // The condition stores the wire value as a canonical string for the
      // field's granularity; antd's DatePicker only accepts dayjs at runtime,
      // so parse and format through `@vef-framework-react/shared`.
      const granularity = selectedField.granularity ?? "day";
      const stringValue = asStringValue(condition.value);
      const dateValue = stringValue ? tryParseDateByGranularity(stringValue, granularity) : null;

      return (
        <DatePicker
          disabled={readonly}
          format={getDateGranularityFormat(granularity)}
          picker={granularity === "day" ? "date" : granularity}
          style={FULL_WIDTH_STYLE}
          value={dateValue}
          onChange={date => onChange({ ...condition, value: date ? formatDateByGranularity(date, granularity) : "" })}
        />
      );
    }

    if (kind === "datetime") {
      const stringValue = asStringValue(condition.value);
      const dateValue = stringValue ? tryParseDate(stringValue) : null;

      return (
        <DatePicker
          showTime
          disabled={readonly}
          format={DEFAULT_DATETIME_FORMAT}
          style={FULL_WIDTH_STYLE}
          value={dateValue}
          onChange={date => onChange({ ...condition, value: date ? formatDate(date, DEFAULT_DATETIME_FORMAT) : "" })}
        />
      );
    }

    return textInput;
  };

  const valueInput = renderValueInput();

  return (
    <div css={ruleRowStyle}>
      <SearchableSelect
        aria-label="条件字段"
        css={subjectSelectStyle}
        disabled={readonly}
        labelRender={({ label }) => label ?? condition.subject}
        options={subjectOptions}
        placeholder="选择字段"
        value={selectedValue}
        onChange={handleFieldChange}
      />

      {isTableSubject && (
        <SearchableSelect
          aria-label="聚合方式"
          css={aggregateSelectStyle}
          disabled={readonly}
          options={AGGREGATE_KINDS.map(kind => { return { label: AGGREGATE_LABELS[kind], value: kind }; })}
          placeholder="聚合"
          value={condition.aggregate}
          onChange={handleAggregateChange}
        />
      )}

      {needsColumn && (
        <SearchableSelect
          aria-label="聚合列"
          css={columnSelectStyle}
          disabled={readonly}
          options={numericColumns.map(column => { return { label: column.label, value: column.key }; })}
          placeholder="选择列"
          value={condition.column || undefined}
          onChange={column => onChange({ ...condition, column })}
        />
      )}

      {/* Holds its slot before a subject resolves: without one there is no
          operator set to offer, so it stays disabled and empty rather than
          showing a stored operator the rule can no longer interpret. */}
      <SearchableSelect
        aria-label="运算符"
        css={operatorSelectStyle}
        disabled={readonly || !selectedField}
        options={operators.map(op => { return { label: OPERATOR_LABELS[op] ?? op, value: op }; })}
        placeholder="运算符"
        value={selectedField && condition.operator ? condition.operator : undefined}
        onChange={handleOperatorChange}
      />

      <div css={valueSlotStyle}>
        {valueInput}
      </div>

      {removeButton}
    </div>
  );
};
