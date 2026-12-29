import type { TimelineEntry } from "../../types";

import { render, screen } from "../../../test-utils";
import { InstanceTimeline } from "./index";

function entry(overrides: Partial<TimelineEntry> = {}): TimelineEntry {
  return {
    kind: "approval",
    name: "审批节点",
    status: "passed",
    startedAt: "2026-07-28 10:37:53",
    ...overrides
  };
}

describe("InstanceTimeline", () => {
  it("shows the predecessor, handover reason and delegation beside the actual assignee", () => {
    render(
      <InstanceTimeline timeline={[
        entry({
          participants: [
            {
              taskId: "t1",
              user: { id: "c", name: "陈晨" },
              delegator: { id: "b", name: "李四" },
              predecessor: { id: "a", name: "张三" },
              handoverReason: "离职",
              status: "pending"
            }
          ]
        })
      ]}
      />
    );

    expect(screen.getByText("陈晨")).toBeVisible();
    expect(screen.getByText("接替 张三（离职）")).toBeVisible();
    expect(screen.getByText("（受 李四 委托）")).toBeVisible();
  });

  it("shows where the approvals must come from and how far each group has got", () => {
    render(
      <InstanceTimeline timeline={[
        entry({
          status: "active",
          groupQuorum: {
            groupBy: "department",
            groupByLabel: "部门",
            groupRule: "fixed_count",
            groupCount: 2,
            minPerGroup: 1,
            groups: [
              {
                key: "s",
                name: "外科",
                approvedCount: 1,
                pendingCount: 1,
                isMet: true
              },
              {
                key: "m",
                name: "内科",
                approvedCount: 0,
                pendingCount: 1,
                isMet: false
              },
              {
                key: "r",
                name: "放射科",
                approvedCount: 0,
                pendingCount: 0,
                isMet: false
              }
            ]
          },
          participants: [
            {
              taskId: "t1",
              user: {
                id: "a",
                name: "张三",
                departmentName: "外科"
              },
              groups: [{ key: "s", name: "外科" }],
              status: "approved"
            },
            {
              taskId: "t2",
              user: {
                id: "b",
                name: "李四",
                departmentName: "外科"
              },
              delegator: {
                id: "c",
                name: "王五",
                departmentName: "内科"
              },
              groups: [{ key: "m", name: "内科" }],
              status: "pending"
            }
          ]
        })
      ]}
      />
    );

    expect(screen.getByText("至少 2 个不同的部门有人同意")).toBeVisible();
    expect(screen.getByText("外科 已同意")).toBeVisible();
    expect(screen.getByText("内科 待同意")).toBeVisible();
    expect(screen.getByText("放射科 未同意")).toBeVisible();
    expect(screen.getByText("代表 内科")).toBeVisible();
    expect(screen.queryByText("代表 外科")).not.toBeInTheDocument();
  });

  it("groups a node header, its participants and its annotations in one column", () => {
    render(
      <InstanceTimeline
        renderEntryExtra={() => <div>请补充单据</div>}
        timeline={[
          entry({
            participants: [
              {
                taskId: "t",
                user: { id: "r", name: "陈晨" },
                status: "pending"
              }
            ]
          })
        ]}
      />
    );
    const note = screen.getByText("请补充单据");
    const column = note.parentElement!;
    expect(column.children[0]).toContainElement(screen.getByText("审批节点"));
    expect(column.children[1]).toContainElement(screen.getByText("陈晨"));
    expect(column.children[2]).toBe(note);
  });

  it("renders an empty state when there are no entries", () => {
    render(<InstanceTimeline timeline={[]} />);

    expect(screen.getByText("暂无流转记录")).toBeInTheDocument();
  });

  it("renders the end entry with the node name as its title", () => {
    render(
      <InstanceTimeline timeline={[
        entry({
          kind: "end",
          name: "结束",
          finishedAt: "2026-07-28 10:38:08"
        })
      ]}
      />
    );

    expect(screen.getByText("结束")).toBeInTheDocument();
  });

  describe("when an entry spans two display times", () => {
    it("renders both ends of the span", () => {
      render(<InstanceTimeline timeline={[entry({ finishedAt: "2026-07-28 11:05:01" })]} />);

      expect(screen.getByText("2026-07-28 10:37 → 2026-07-28 11:05")).toBeInTheDocument();
    });
  });

  describe("when an entry opens and closes at the same moment", () => {
    it("renders a single timestamp instead of an identical span", () => {
      render(
        <InstanceTimeline timeline={[
          entry({
            kind: "end",
            name: "结束",
            startedAt: "2026-07-28 10:38:08",
            finishedAt: "2026-07-28 10:38:08"
          })
        ]}
        />
      );

      expect(screen.getByText("2026-07-28 10:38")).toBeInTheDocument();
      expect(screen.queryByText("2026-07-28 10:38 → 2026-07-28 10:38")).not.toBeInTheDocument();
    });

    // The display resolves to the minute, so seconds that differ inside one
    // minute still render as one timestamp — collapsing on the raw values
    // would leave this case reading as "10:37 → 10:37".
    it("collapses a span whose ends differ only in seconds", () => {
      render(<InstanceTimeline timeline={[entry({ startedAt: "2026-07-28 10:37:01", finishedAt: "2026-07-28 10:37:59" })]} />);

      expect(screen.getByText("2026-07-28 10:37")).toBeInTheDocument();
      expect(screen.queryByText("2026-07-28 10:37 → 2026-07-28 10:37")).not.toBeInTheDocument();
    });
  });

  describe("when an entry is still open", () => {
    it("renders only the start time", () => {
      render(<InstanceTimeline timeline={[entry({ status: "active" })]} />);

      expect(screen.getByText("2026-07-28 10:37")).toBeInTheDocument();
    });
  });
});
