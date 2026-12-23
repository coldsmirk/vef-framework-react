import { createEmptyDraft, initiatorsForSubmit, missingTitleField } from "./types";
import { voidPolicyIssue } from "./void-policy";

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

describe("createEmptyDraft", () => {
  it("seeds the given tenant with standalone defaults", () => {
    const draft = createEmptyDraft("t1");

    expect(draft.basic.tenantId).toBe("t1");
    expect(draft.basic.mode).toBe("form");
    expect(draft.basic.businessKind).toBeUndefined();
    expect(draft.basic.isAllInitiationAllowed).toBe(false);
    expect(draft.basic.isShared).toBe(false);
    expect(draft.formTableName).toBeUndefined();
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
