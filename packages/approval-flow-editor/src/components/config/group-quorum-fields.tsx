import type { FC } from "react";

import type { GroupingKind, GroupQuorum, GroupRule } from "../../types";

import { css } from "@emotion/react";
import { globalCssVars, InputNumber, SearchableSelect } from "@vef-framework-react/components";

import { useEditorPlugins } from "../../plugins";
import { describeGroupQuorum } from "../../shared/group-quorum";
import { GROUP_QUORUM_DEFAULTS } from "../../shared/normalize-node-data";
import { fullWidthStyle } from "../../styles";
import { BUILTIN_GROUPINGS } from "../../types";
import { FormField } from "./shared";

/**
 * The select value standing for no quorum, which is no grouping's kind.
 */
const UNRESTRICTED = "";

const hintStyle = css({
  fontSize: globalCssVars.fontSizeSm,
  lineHeight: globalCssVars.lineHeightSm,
  color: globalCssVars.colorTextTertiary
});

/**
 * What choosing a grouping starts from: every configured rule has to agree,
 * the reason to tell rules apart, while other groupings ask for two different
 * ones.
 */
function newGroupQuorum(groupBy: GroupingKind): GroupQuorum {
  const groupRule: GroupRule = groupBy === "assignee_rule" ? "all" : "fixed_count";

  return {
    ...GROUP_QUORUM_DEFAULTS,
    groupBy,
    groupRule,
    groupCount: 2
  };
}

interface GroupQuorumFieldsProps {
  value: GroupQuorum | undefined;
  onChange: (value: GroupQuorum | undefined) => void;
  disabled?: boolean;
}

/**
 * Where a parallel node's approvals must come from, set beside its pass rule.
 */
export const GroupQuorumFields: FC<GroupQuorumFieldsProps> = ({
  value,
  onChange,
  disabled
}) => {
  const { groupings = BUILTIN_GROUPINGS } = useEditorPlugins();
  const label = groupings.find(grouping => grouping.kind === value?.groupBy)?.label ?? value?.groupBy ?? "";

  const groupingOptions = [
    { label: "不限", value: UNRESTRICTED },
    ...groupings.map(grouping => {
      return { label: `按${grouping.label}`, value: grouping.kind };
    })
  ];
  const groupRuleOptions: Array<{ label: string; value: GroupRule }> = [
    { label: `至少几个不同的${label}`, value: "fixed_count" },
    { label: `每个${label}`, value: "all" }
  ];

  return (
    <>
      <FormField label="同意人员来源">
        <SearchableSelect
          aria-label="同意人员来源"
          css={fullWidthStyle}
          disabled={disabled}
          options={groupingOptions}
          value={value?.groupBy ?? UNRESTRICTED}
          onChange={groupBy => onChange(groupBy === UNRESTRICTED ? undefined : newGroupQuorum(groupBy))}
        />
      </FormField>

      {value && (
        <>
          <FormField label="来源要求">
            <SearchableSelect
              aria-label="来源要求"
              css={fullWidthStyle}
              disabled={disabled}
              options={groupRuleOptions}
              value={value.groupRule}
              onChange={groupRule => onChange({ ...value, groupRule })}
            />
          </FormField>

          {value.groupRule === "fixed_count" && (
            <FormField label={`${label}数量`}>
              <InputNumber
                aria-label={`${label}数量`}
                css={fullWidthStyle}
                disabled={disabled}
                min={1}
                precision={0}
                value={value.groupCount}
                onChange={groupCount => onChange({ ...value, groupCount: groupCount ?? 1 })}
              />
            </FormField>
          )}

          <FormField label={`每个${label}至少同意人数`}>
            <InputNumber
              aria-label={`每个${label}至少同意人数`}
              css={fullWidthStyle}
              disabled={disabled}
              min={1}
              precision={0}
              value={value.minPerGroup}
              onChange={minPerGroup => onChange({ ...value, minPerGroup: minPerGroup ?? 1 })}
            />
          </FormField>

          <div css={hintStyle}>
            {`${describeGroupQuorum(value, label)}，并满足通过规则，节点才会通过。审批人达不到这个要求时，按“无审批人时”处理。`}
          </div>
        </>
      )}
    </>
  );
};
