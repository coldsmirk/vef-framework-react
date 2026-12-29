import type { GroupQuorum } from "../types";

/**
 * States a group quorum as one sentence, `label` naming the grouping
 * (部门, 审批人配置, …). The designer and the instance views share it, so a
 * requirement reads the same where it is set and where it is met.
 */
export function describeGroupQuorum({
  groupRule,
  groupCount = 1,
  minPerGroup = 1
}: GroupQuorum, label: string): string {
  if (groupRule === "all") {
    return minPerGroup > 1
      ? `每个${label}都需至少 ${minPerGroup} 人同意`
      : `每个${label}都需有人同意`;
  }

  return minPerGroup > 1
    ? `至少 ${groupCount} 个${label}各有 ${minPerGroup} 人同意`
    : `至少 ${groupCount} 个不同的${label}有人同意`;
}
