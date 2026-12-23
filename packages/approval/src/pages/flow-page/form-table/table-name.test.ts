import { formTableNameIssue, suggestFormTableName } from "./table-name";

describe("suggestFormTableName", () => {
  it("lowercases the code and joins its words with single underscores", () => {
    expect(suggestFormTableName("Leave-Request v2")).toBe("leave_request_v2");
  });

  it("drops leading digits and underscores", () => {
    expect(suggestFormTableName("2024_expense")).toBe("expense");
  });

  it("cuts to the length limit without a trailing underscore", () => {
    expect(suggestFormTableName("purchase_requisition_approval_form")).toBe("purchase_requisition_approval_fo");
    expect(suggestFormTableName("technical_application_terminate_approval")).toBe("technical_application_terminate");
  });

  it("keeps a code of the greatest length whole", () => {
    expect(suggestFormTableName("study_abort_application_approval")).toBe("study_abort_application_approval");
  });

  it("answers empty for a code without a usable character", () => {
    expect(suggestFormTableName("请假")).toBe("");
  });
});

describe("formTableNameIssue", () => {
  it("accepts lowercase words joined by single underscores", () => {
    expect(formTableNameIssue("leave_request")).toBeUndefined();
    expect(formTableNameIssue("a".repeat(32))).toBeUndefined();
  });

  it("requires a name", () => {
    expect(formTableNameIssue("")).toBe("请填写存储表名");
  });

  it("rejects a name over the length limit", () => {
    expect(formTableNameIssue("a".repeat(33))).toBe("存储表名不能超过 32 个字符");
  });

  it("rejects names the backend refuses", () => {
    for (const name of ["Leave", "1leave", "leave__request", "leave_", "_leave", "leave-request"]) {
      expect(formTableNameIssue(name)).toBe("存储表名只能使用小写字母、数字和单个下划线，并以字母开头、不以下划线结尾");
    }
  });
});
