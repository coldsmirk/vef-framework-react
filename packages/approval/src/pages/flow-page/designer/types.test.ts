import type { BusinessBindingConfig } from "../../../types";

import {
  createEmptyDraft,
  formTableNameForSubmit,
  formTableNameIssue,
  hasFormTables,
  initiatorsForSubmit,
  isBindingValid,
  missingTitleField,
  suggestFormTableName
} from "./types";
import { voidPolicyIssue } from "./void-policy";

function validBinding(): BusinessBindingConfig {
  return {
    tableName: "biz_order",
    keyColumns: ["id"],
    statusColumn: "approval_status",
    instanceIdColumn: "approval_instance_id"
  };
}

describe("void policy validation", () => {
  const { basic } = createEmptyDraft("t");

  it("rejects a shared request flow shadowed by the target's trimmed code", () => {
    expect(voidPolicyIssue({
      ...basic,
      code: " cancel ",
      voidPolicy: "approval",
      voidFlowCode: "cancel"
    }, true)).toBe("作废申请流程不能选择当前流程自身");
  });

  it("only allows a request flow under the approval policy", () => {
    expect(voidPolicyIssue({
      ...basic,
      voidPolicy: "disabled",
      voidFlowCode: "void"
    }, true)).toBeTruthy();
    expect(voidPolicyIssue({
      ...basic,
      voidPolicy: "direct",
      voidFlowCode: "void"
    }, true)).toBeTruthy();
    expect(voidPolicyIssue({ ...basic, voidPolicy: "approval" }, true)).toBeTruthy();
    expect(voidPolicyIssue({ ...basic, voidPolicy: "direct" }, true)).toBeUndefined();
    expect(voidPolicyIssue({ ...basic, voidPolicy: "direct" }, false)).toBeTruthy();
    expect(voidPolicyIssue({ ...basic, voidPolicy: "disabled" }, false)).toBeUndefined();
  });
});

describe("business title fields", () => {
  it("checks root-level field references against the selected catalog", () => {
    expect(missingTitleField("{{.flowName}} · {{.formData.topic}}", [{ key: "topic" }])).toBeUndefined();
    expect(missingTitleField("{{$.formData.topic}}", [])).toBe("topic");
    expect(missingTitleField("{{with .other}}{{.formData.topic}}{{end}}", [])).toBeUndefined();
  });
});

describe("isBindingValid", () => {
  it("accepts a complete minimal binding", () => {
    expect(isBindingValid(validBinding())).toBe(true);
  });

  it("accepts optional time columns when they are identifiers", () => {
    expect(isBindingValid({
      ...validBinding(),
      startedAtColumn: "started_at",
      finishedAtColumn: "finished_at"
    })).toBe(true);
  });

  it("accepts composite key columns", () => {
    expect(isBindingValid({ ...validBinding(), keyColumns: ["tenant_id", "order_no"] })).toBe(true);
  });

  it("rejects an absent binding", () => {
    expect(isBindingValid(undefined)).toBe(false);
  });

  it("rejects empty key columns", () => {
    expect(isBindingValid({ ...validBinding(), keyColumns: [] })).toBe(false);
  });

  it("rejects a missing instance-id column", () => {
    expect(isBindingValid({ ...validBinding(), instanceIdColumn: undefined })).toBe(false);
  });

  it("rejects a non-identifier table name", () => {
    expect(isBindingValid({ ...validBinding(), tableName: "biz-order" })).toBe(false);
  });

  it("rejects a non-identifier key column", () => {
    expect(isBindingValid({ ...validBinding(), keyColumns: ["order no"] })).toBe(false);
  });

  it("rejects a blank status-mapping value", () => {
    expect(isBindingValid({ ...validBinding(), statusMapping: { approved: " " } })).toBe(false);
  });

  it("accepts a populated status mapping", () => {
    expect(isBindingValid({ ...validBinding(), statusMapping: { approved: "PASSED" } })).toBe(true);
  });
});

describe("createEmptyDraft", () => {
  it("seeds the given tenant with standalone defaults", () => {
    const draft = createEmptyDraft("t1");

    expect(draft.basic.tenantId).toBe("t1");
    expect(draft.basic.businessKind).toBeUndefined();
    expect(draft.basic.isAllInitiationAllowed).toBe(false);
    expect(draft.basic.isShared).toBe(false);
    expect(draft.storageMode).toBe("json");
    expect(draft.flowDefinition.nodes).toHaveLength(0);
  });
});

function draftWithRules(isAllInitiationAllowed: boolean, ids: string[][]) {
  const draft = createEmptyDraft("t1");

  draft.basic.isAllInitiationAllowed = isAllInitiationAllowed;
  draft.initiators = ids.map(entry => {
    return { kind: "user" as const, ids: entry };
  });

  return draft;
}

describe("initiatorsForSubmit", () => {
  it("keeps the rules of a restricted flow", () => {
    expect(initiatorsForSubmit(draftWithRules(false, [["u1"], ["u2", "u3"]]))).toEqual([
      { kind: "user", ids: ["u1"] },
      { kind: "user", ids: ["u2", "u3"] }
    ]);
  });

  it("drops rules with nothing selected", () => {
    expect(initiatorsForSubmit(draftWithRules(false, [["u1"], []]))).toEqual([{ kind: "user", ids: ["u1"] }]);
  });

  // The two settings are mutually exclusive server-side, and the editor hides
  // the rules rather than clearing them — so rules typed before the switch was
  // turned on are still in the draft and must not reach the backend.
  it("drops every rule when the flow is open to everyone", () => {
    expect(initiatorsForSubmit(draftWithRules(true, [["u1"], ["u2"]]))).toEqual([]);
  });
});

describe("suggestFormTableName", () => {
  it("lowercases the code and joins its words with single underscores", () => {
    expect(suggestFormTableName("Leave-Request v2")).toBe("leave_request_v2");
  });

  it("drops leading digits and underscores", () => {
    expect(suggestFormTableName("2024_expense")).toBe("expense");
  });

  it("cuts to the length limit without a trailing underscore", () => {
    expect(suggestFormTableName("purchase_requisition_form_x")).toBe("purchase_requisition_for");
    expect(suggestFormTableName("purchase_requisition_ab_cd")).toBe("purchase_requisition_ab");
  });

  it("answers empty for a code without a usable character", () => {
    expect(suggestFormTableName("请假")).toBe("");
  });
});

describe("formTableNameIssue", () => {
  it("accepts lowercase words joined by single underscores", () => {
    expect(formTableNameIssue("leave_request")).toBeUndefined();
  });

  it("requires a name", () => {
    expect(formTableNameIssue("")).toBe("独立表存储需要填写存储表名");
  });

  it("rejects a name over the length limit", () => {
    expect(formTableNameIssue("a".repeat(25))).toBe("存储表名不能超过 24 个字符");
  });

  it("rejects names the backend refuses", () => {
    for (const name of ["Leave", "1leave", "leave__request", "leave_", "_leave", "leave-request"]) {
      expect(formTableNameIssue(name)).toBe("存储表名只能使用小写字母、数字和单个下划线，并以字母开头、不以下划线结尾");
    }
  });
});

function tableDraft(patch: Partial<ReturnType<typeof createEmptyDraft>>) {
  return { ...createEmptyDraft("t1"), ...patch };
}

describe("formTableNameForSubmit", () => {
  it("saves the trimmed name under table storage", () => {
    expect(formTableNameForSubmit(tableDraft({ storageMode: "table", formTableName: " leave " }))).toBe("leave");
  });

  it("saves no name for a JSON flow without tables, so an abandoned name is not kept", () => {
    expect(formTableNameForSubmit(tableDraft({ storageMode: "json", formTableName: "leave" }))).toBe("");
  });

  it("saves no name for a business flow, which always stores JSON", () => {
    const draft = tableDraft({ storageMode: "table", formTableName: "leave" });

    draft.basic.businessKind = "order";

    expect(formTableNameForSubmit(draft)).toBe("");
  });

  it("restates the existing tables' name whatever the mode and the input", () => {
    const formStorage = {
      flowId: "f1",
      tableName: "leave",
      versionId: "v1",
      isStale: false
    };

    expect(formTableNameForSubmit(tableDraft({
      storageMode: "json",
      formTableName: "",
      formStorage
    }))).toBe("leave");
    expect(formTableNameForSubmit(tableDraft({
      storageMode: "table",
      formTableName: "other",
      formStorage
    }))).toBe("leave");
  });

  it("treats a named flow without tables as free to rename", () => {
    const formStorage = {
      flowId: "f1",
      tableName: "leave",
      isStale: false
    };
    const draft = tableDraft({
      storageMode: "table",
      formTableName: "leave_v2",
      formStorage
    });

    expect(hasFormTables(draft)).toBe(false);
    expect(formTableNameForSubmit(draft)).toBe("leave_v2");
  });
});
