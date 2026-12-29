import { describe, expect, it } from "vitest";

import { describeGroupQuorum } from "./group-quorum";

describe("describeGroupQuorum", () => {
  it.each([
    [{ groupRule: "fixed_count", groupCount: 2 }, "至少 2 个不同的部门有人同意"],
    [
      {
        groupRule: "fixed_count",
        groupCount: 2,
        minPerGroup: 2
      },
      "至少 2 个部门各有 2 人同意"
    ],
    [{ groupRule: "all", minPerGroup: 1 }, "每个部门都需有人同意"],
    [{ groupRule: "all", minPerGroup: 2 }, "每个部门都需至少 2 人同意"]
  ] as const)("reads %o as one sentence", (quorum, sentence) => {
    expect(describeGroupQuorum({ groupBy: "department", ...quorum }, "部门")).toBe(sentence);
  });
});
