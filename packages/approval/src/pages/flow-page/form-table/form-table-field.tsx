import type { FormStorage } from "../../../types";

import { Flex, globalCssVars, Switch, Text } from "@vef-framework-react/components";
import { useId } from "react";

import { FORM_TABLE_NAME_HINT, FORM_TABLE_PREFIX, suggestFormTableName } from "./table-name";
import { TableNameInput } from "./table-name-input";

// As tall as the name's input, so turning the switch on moves nothing below.
const rowStyle = { minHeight: 32 };

export interface FormTableFieldProps {
  /**
   * The storage table name the flow is created with; undefined creates it
   * without storage tables.
   */
  value: string | undefined;
  /**
   * The flow's code, from which a name is proposed when the switch is turned
   * on.
   */
  flowCode: string;
  /**
   * Why the name cannot be saved (`formTableNameIssue`), replacing the hint.
   */
  issue?: string;
  onChange: (value: string | undefined) => void;
}

/**
 * Whether a flow being created keeps its form data in storage tables too, and
 * what they are called. An existing flow turns them on and off in
 * `FormStoragePanel`, which builds them from the instances it already has.
 */
export function FormTableField({
  value,
  flowCode,
  issue,
  onChange
}: FormTableFieldProps) {
  const labelId = useId();
  const enabled = value !== undefined;

  return (
    <Flex align="center" gap="small" style={rowStyle} wrap="wrap">
      <Text id={labelId} type="secondary">独立存储表</Text>
      <Switch aria-labelledby={labelId} checked={enabled} onChange={checked => onChange(checked ? suggestFormTableName(flowCode) : undefined)} />
      {enabled && <TableNameInput invalid={issue !== undefined} style={{ width: 380 }} value={value} onChange={onChange} />}

      <Text style={{ fontSize: globalCssVars.fontSizeSm }} type={issue ? "danger" : "secondary"}>
        {issue ?? (enabled
          ? `表单数据另存一份到独立的表（明细表各自成表），供报表直接查询；流程首次发布时建表。${FORM_TABLE_NAME_HINT}`
          : "需要用报表或 SQL 直接查询表单数据时开启，流程发布后也可以随时启用。")}
      </Text>
    </Flex>
  );
}

/**
 * Tells the designer of an existing flow that its storage tables follow the
 * design being edited.
 */
export function FormTableSummary({ formStorage }: { formStorage: FormStorage }) {
  return (
    <Flex align="center" gap="small" style={rowStyle} wrap="wrap">
      <Text type="secondary">独立存储表</Text>
      <Text code>{`${FORM_TABLE_PREFIX}${formStorage.tableName}`}</Text>
      <Text style={{ fontSize: globalCssVars.fontSizeSm }} type="secondary">发布后，存储表按新的表单调整。</Text>
    </Flex>
  );
}
