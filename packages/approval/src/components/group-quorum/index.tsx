import type { ApproverGroupProgress, GroupQuorumProgress, NodeParticipant } from "../../types";

import { describeGroupQuorum } from "@vef-framework-react/approval-flow-editor";
import { Flex, globalCssVars, Tag, Text } from "@vef-framework-react/components";

/**
 * How one group stands: represented, still able to be, or out of the running —
 * the last also where the node was decided without it.
 */
function describeGroup(group: ApproverGroupProgress, minPerGroup: number): { color: string; status: string } {
  const count = minPerGroup > 1 ? ` ${group.approvedCount}/${minPerGroup}` : "";

  if (group.isMet) {
    return { color: "success", status: `已同意${count}` };
  }

  return group.pendingCount > 0
    ? { color: "processing", status: `待同意${count}` }
    : { color: "default", status: `未同意${count}` };
}

/**
 * The groups a participant's approval counts for, where their own department
 * does not already say it: a delegate votes for the delegator's department,
 * and other groupings show nowhere else.
 */
export function describeParticipantGroups({ groups = [], user }: NodeParticipant): string | undefined {
  const names = groups.map(group => group.name).filter(name => name !== user.departmentName);

  return names.length > 0 ? `代表 ${names.join("、")}` : undefined;
}

/**
 * Where a node's approvals must come from, and how far each group has got.
 * The groups are listed once the node is reached.
 */
export function GroupQuorumSummary({ quorum }: { quorum: GroupQuorumProgress }) {
  return (
    <Flex align="center" gap="small" wrap="wrap">
      <Text style={{ fontSize: globalCssVars.fontSizeSm }} type="secondary">
        {describeGroupQuorum(quorum, quorum.groupByLabel)}
      </Text>

      {quorum.groups.map(group => {
        const { color, status } = describeGroup(group, quorum.minPerGroup ?? 1);

        return (
          <Tag key={group.key} color={color} style={{ marginInlineEnd: 0 }}>
            {`${group.name} ${status}`}
          </Tag>
        );
      })}
    </Flex>
  );
}
