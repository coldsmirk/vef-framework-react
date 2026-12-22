import type {
  Block,
  ButtonField,
  FieldLinkage,
  FieldLinkageRule,
  LinkageConditionLeaf,
  LinkageOperator,
  RuntimeSchema,
  TextfieldField
} from "../../types";
import type { ValidationIssue } from "./index";

import {
  collectConditionEffectRules,
  defaultEvaluateAssignExpression,
  defaultEvaluateExpression,
  deriveDefaultValues,
  deriveEvaluationVariables,
  emptyRuntimeState,
  evaluateConditionEffectTruths,
  evaluateLinkage,
  evaluateRuntimeStates,
  getFieldEventTriggerKinds,
  getLinkageSourceKeys,
  getTriggerEffectSequences,
  isEmptyRuntimeValue,
  resolveLinkageEvaluators,
  validateLinkageSchema
} from "./index";
import { matchLeaf } from "./operators";

function makeField(key: string, overrides: Partial<TextfieldField> = {}): TextfieldField {
  return {
    id: `Field_${key}`,
    type: "textfield",
    key,
    label: key,
    ...overrides
  };
}

function makeSchema(fields: Block[]): RuntimeSchema {
  return {
    id: "Form_1",
    children: fields
  };
}

/**
 * A leaf condition on `sourceKey "v"` for direct `matchLeaf` exercises.
 */
function leafOf(operator: LinkageOperator, value?: unknown): LinkageConditionLeaf {
  return {
    kind: "leaf",
    sourceKey: "v",
    operator,
    value
  };
}

function codesOf(issues: ValidationIssue[]): string[] {
  return issues.map(issue => issue.code);
}

/**
 * A condition trigger comparing `sourceKey` eq "1".
 */
function leafTrigger(sourceKey: string): FieldLinkageRule["trigger"] {
  return {
    kind: "condition",
    condition: {
      kind: "leaf",
      sourceKey,
      operator: "eq",
      value: "1"
    }
  };
}

/**
 * A field whose single condition rule sources `sourceKey` and runs `actions`.
 */
function fieldWithRule(key: string, sourceKey: string, actions: FieldLinkageRule["actions"]): TextfieldField {
  return makeField(key, {
    linkage: {
      rules: [
        {
          id: `Rule_${key}`,
          trigger: leafTrigger(sourceKey),
          actions
        }
      ]
    }
  });
}

/**
 * A `set_fields` effect writing to `targetKey` — paired with a rule-level
 * `retrigger: "always"` condition trigger to register cycle edges.
 */
function setFieldAction(targetKey: string): FieldLinkageRule["actions"][number] {
  return {
    type: "set_fields",
    assignments: [{ targetKey, value: { kind: "literal", value: 1 } }]
  };
}

/**
 * A field whose single condition rule sources `sourceKey`, retriggers on every
 * tracked change (`retrigger: "always"`), and runs `actions`.
 */
function fieldWithAlwaysRule(key: string, sourceKey: string, actions: FieldLinkageRule["actions"]): TextfieldField {
  return makeField(key, {
    linkage: {
      rules: [
        {
          id: `Rule_${key}`,
          trigger: {
            kind: "condition",
            retrigger: "always",
            condition: {
              kind: "leaf",
              sourceKey,
              operator: "eq",
              value: "1"
            }
          },
          actions
        }
      ]
    }
  });
}

/**
 * A root field, a hide-when-status-off field, and a subform whose template
 * field carries its own linkage — the `evaluateRuntimeStates` scoping fixture.
 */
function statesSchema(): RuntimeSchema {
  return makeSchema([
    makeField("status"),
    makeField("target", {
      linkage: {
        rules: [
          {
            id: "Rule_1",
            trigger: {
              kind: "condition",
              condition: {
                kind: "leaf",
                sourceKey: "status",
                operator: "eq",
                value: "off"
              }
            },
            actions: [{ type: "hide" }]
          }
        ]
      }
    }),
    {
      id: "Sub_lines",
      type: "subform",
      variant: "stack",
      key: "lines",
      template: [
        makeField("note", {
          id: "Field_row_note",
          linkage: { defaults: { hidden: true } }
        })
      ]
    }
  ]);
}

describe("linkage engine", () => {
  describe("state lane — leaf conditions", () => {
    it("applies show action when a leaf eq condition matches", () => {
      const field = makeField("target", {
        linkage: {
          defaults: { hidden: true },
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "type",
                  operator: "eq",
                  value: "enterprise"
                }
              },
              actions: [{ type: "show" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { type: "enterprise" }).hidden).toBe(false);
      expect(evaluateLinkage(field, { type: "personal" }).hidden).toBe(true);
    });

    it("respects rule order — later matching rule overwrites earlier", () => {
      const field = makeField("target", {
        linkage: {
          defaults: { hidden: true },
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "type",
                  operator: "eq",
                  value: "enterprise"
                }
              },
              actions: [{ type: "show" }]
            },
            {
              id: "Rule_2",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "type",
                  operator: "contains",
                  value: "blocked"
                }
              },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { type: "enterprise-blocked" }).hidden).toBe(true);
    });

    it("applies every state action in a multi-action rule in order", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "type",
                  operator: "eq",
                  value: "vip"
                }
              },
              actions: [
                { type: "require" },
                { type: "assign", value: { kind: "literal", value: "gold" } }
              ]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { type: "vip" })).toMatchObject({
        required: true,
        assigned: true,
        assignedValue: "gold"
      });
    });

    it("supports dynamic required and literal assignment", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "type",
                  operator: "notEmpty"
                }
              },
              actions: [{ type: "require" }]
            },
            {
              id: "Rule_2",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "type",
                  operator: "eq",
                  value: "enterprise"
                }
              },
              actions: [{ type: "assign", value: { kind: "literal", value: "approved" } }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { type: "personal" }).required).toBe(true);
      expect(evaluateLinkage(field, { type: "enterprise" })).toMatchObject({
        assigned: true,
        assignedValue: "approved",
        required: true
      });
    });

    it("treats an empty source as non-matching for ordered operators", () => {
      const field = makeField("target", {
        linkage: {
          defaults: { hidden: true },
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "amount",
                  operator: "gte",
                  value: 0
                }
              },
              actions: [{ type: "show" }]
            }
          ]
        }
      });

      // An unset / empty field must not coerce to 0 and satisfy `gte 0`.
      expect(evaluateLinkage(field, {}).hidden).toBe(true);
      expect(evaluateLinkage(field, { amount: "" }).hidden).toBe(true);
      expect(evaluateLinkage(field, { amount: 5 }).hidden).toBe(false);
    });

    it("treats an empty expected value as non-matching for contains", () => {
      const field = makeField("target", {
        linkage: {
          defaults: { hidden: true },
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "name",
                  operator: "contains"
                }
              },
              actions: [{ type: "show" }]
            }
          ]
        }
      });

      // A contains-leaf with no configured value must not match every string.
      expect(evaluateLinkage(field, { name: "anything" }).hidden).toBe(true);
    });
  });

  describe("state lane — effect actions are skipped", () => {
    it("folds the state action but never the effect action in a mixed rule", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "type",
                  operator: "eq",
                  value: "vip"
                }
              },
              actions: [
                { type: "hide" },
                { type: "alert", message: { kind: "literal", value: "hi" } }
              ]
            }
          ]
        }
      });

      // hide is folded; the alert effect must not corrupt state or throw.
      expect(evaluateLinkage(field, { type: "vip" })).toMatchObject({
        hidden: true,
        assigned: false
      });
    });

    it("leaves state at its defaults for an effect-only condition rule", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "amount",
                  operator: "gt",
                  value: 100
                }
              },
              actions: [
                {
                  type: "set_fields",
                  assignments: [{ targetKey: "other", value: { kind: "literal", value: 1 } }]
                }
              ]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { amount: 200 })).toMatchObject({
        hidden: false,
        disabled: false,
        required: false,
        assigned: false
      });
    });

    it("never derives state from an edge-triggered rule", () => {
      const field = makeField("target", {
        linkage: {
          defaults: { hidden: true },
          rules: [
            {
              id: "Rule_1",
              trigger: { kind: "change" },
              actions: [{ type: "alert", message: { kind: "literal", value: "changed" } }]
            }
          ]
        }
      });

      // The change-triggered rule is ignored by the state lane; defaults stand.
      expect(evaluateLinkage(field, { target: "x" }).hidden).toBe(true);
    });
  });

  describe("state lane — group conditions", () => {
    it("requires all children to match under all-logic", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "group",
                  logic: "all",
                  children: [
                    {
                      kind: "leaf",
                      sourceKey: "type",
                      operator: "eq",
                      value: "vip"
                    },
                    {
                      kind: "leaf",
                      sourceKey: "amount",
                      operator: "gt",
                      value: 100
                    }
                  ]
                }
              },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { type: "vip", amount: 200 }).hidden).toBe(true);
      expect(evaluateLinkage(field, { type: "vip", amount: 50 }).hidden).toBe(false);
      expect(evaluateLinkage(field, { type: "regular", amount: 200 }).hidden).toBe(false);
    });

    it("any-logic matches when at least one child matches", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "group",
                  logic: "any",
                  children: [
                    {
                      kind: "leaf",
                      sourceKey: "a",
                      operator: "eq",
                      value: "x"
                    },
                    {
                      kind: "leaf",
                      sourceKey: "b",
                      operator: "eq",
                      value: "y"
                    }
                  ]
                }
              },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { a: "x", b: "z" }).hidden).toBe(true);
      expect(evaluateLinkage(field, { a: "z", b: "y" }).hidden).toBe(true);
      expect(evaluateLinkage(field, { a: "z", b: "z" }).hidden).toBe(false);
    });

    it("supports nested groups combining all and any", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "group",
                  logic: "all",
                  children: [
                    {
                      kind: "leaf",
                      sourceKey: "a",
                      operator: "eq",
                      value: "x"
                    },
                    {
                      kind: "group",
                      logic: "any",
                      children: [
                        {
                          kind: "leaf",
                          sourceKey: "b",
                          operator: "eq",
                          value: "y"
                        },
                        {
                          kind: "leaf",
                          sourceKey: "c",
                          operator: "eq",
                          value: "z"
                        }
                      ]
                    }
                  ]
                }
              },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, {
        a: "x",
        b: "y",
        c: "?"
      }).hidden).toBe(true);
      expect(evaluateLinkage(field, {
        a: "x",
        b: "?",
        c: "z"
      }).hidden).toBe(true);
      expect(evaluateLinkage(field, {
        a: "x",
        b: "?",
        c: "?"
      }).hidden).toBe(false);
      expect(evaluateLinkage(field, {
        a: "?",
        b: "y",
        c: "z"
      }).hidden).toBe(false);
    });

    it("applies a rule whose all-group has no children", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "group",
                  logic: "all",
                  children: []
                }
              },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, {}).hidden).toBe(true);
    });

    it("never applies a rule whose any-group has no children", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "group",
                  logic: "any",
                  children: []
                }
              },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, {}).hidden).toBe(false);
    });
  });

  describe("state lane — expression conditions", () => {
    it("invokes the default JS evaluator and returns a boolean", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "expression",
                  source: "field.type === 'enterprise' && field.amount > 10"
                }
              },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { type: "enterprise", amount: 20 }).hidden).toBe(true);
      expect(evaluateLinkage(field, { type: "enterprise", amount: 5 }).hidden).toBe(false);
    });

    it("returns false rather than throw on a broken expression", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: { kind: "condition", condition: { kind: "expression", source: "this is not javascript" } },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, {}).hidden).toBe(false);
    });

    it("honors a host-supplied expression evaluator override", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: { kind: "condition", condition: { kind: "expression", source: "ignored" } },
              actions: [{ type: "show" }]
            }
          ]
        }
      });

      const evaluators = {
        evaluateExpression: vi.fn().mockReturnValue(true)
      };

      const state = evaluateLinkage(field, { foo: 1 }, { evaluators });
      expect(state.hidden).toBe(false);
      // The evaluator now also receives the (here absent) evaluation context.
      expect(evaluators.evaluateExpression).toHaveBeenCalledWith("ignored", { foo: 1 }, undefined);
    });
  });

  describe("evaluation scope", () => {
    it("exposes $vars and $form to an expression condition", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: { kind: "condition", condition: { kind: "expression", source: "$vars.flag === true && $form.amount > 5" } },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { amount: 10 }, { evaluationContext: { variables: { flag: true } } }).hidden).toBe(true);
      expect(evaluateLinkage(field, { amount: 10 }, { evaluationContext: { variables: { flag: false } } }).hidden).toBe(false);
      expect(evaluateLinkage(field, { amount: 3 }, { evaluationContext: { variables: { flag: true } } }).hidden).toBe(false);
    });

    it("keeps the legacy `field` alias working alongside $form", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: { kind: "condition", condition: { kind: "expression", source: "field.amount === $form.amount" } },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { amount: 1 }).hidden).toBe(true);
    });

    it("resolves $vars in an assign expression", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "base",
                  operator: "notEmpty"
                }
              },
              actions: [{ type: "assign", value: { kind: "expression", source: "$form.base + $vars.tax" } }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { base: 100 }, { evaluationContext: { variables: { tax: 8 } } }).assignedValue).toBe(108);
    });

    it("resolves a $-rooted leaf source path against the evaluation context", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "$user.departmentId",
                  operator: "eq",
                  value: "dept-1"
                }
              },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, {}, { evaluationContext: { user: { departmentId: "dept-1" } } }).hidden).toBe(true);
      expect(evaluateLinkage(field, {}, { evaluationContext: { user: { departmentId: "dept-2" } } }).hidden).toBe(false);
      // No context at all: the path resolves to undefined and never matches.
      expect(evaluateLinkage(field, {}).hidden).toBe(false);
    });

    it("resolves a broken or unknown context path to undefined instead of crashing", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "$user.profile.city",
                  operator: "empty"
                }
              },
              actions: [{ type: "hide" }]
            },
            {
              id: "R2",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "$unknown.thing",
                  operator: "notEmpty"
                }
              },
              actions: [{ type: "disable" }]
            }
          ]
        }
      });

      // `$user.profile` is a primitive — the deeper segment degrades to
      // undefined, which `empty` matches; the unknown root never matches.
      const state = evaluateLinkage(field, {}, { evaluationContext: { user: { profile: "not-an-object" } } });

      expect(state.hidden).toBe(true);
      expect(state.disabled).toBe(false);
    });

    it("exposes the applicant and the host globals to expressions", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: { kind: "condition", condition: { kind: "expression", source: "$globals.limit > 0" } },
              actions: [{ type: "assign", value: { kind: "expression", source: "$applicant.name + '/' + $globals.limit" } }]
            }
          ]
        }
      });

      const state = evaluateLinkage(field, {}, {
        evaluationContext: {
          applicant: { name: "张三" },
          globals: { limit: 500 }
        }
      });

      expect(state.assignedValue).toBe("张三/500");
    });

    it("resolves an applicant leaf source the same for every viewer", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "$applicant.departmentId",
                  operator: "eq",
                  value: "dept-finance"
                }
              },
              actions: [{ type: "show" }]
            }
          ],
          defaults: { hidden: true }
        }
      });

      const context = { applicant: { departmentId: "dept-finance" }, user: { departmentId: "dept-it" } };

      expect(evaluateLinkage(field, {}, { evaluationContext: context }).hidden).toBe(false);
    });

    it("tracks the form key behind a $form leaf source", () => {
      const keys = getLinkageSourceKeys({
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "$form.amount",
                  operator: "notEmpty"
                }
              },
              actions: [{ type: "require" }]
            }
          ]
        }
      });

      expect(keys).toEqual(["amount"]);
    });

    it("excludes $-rooted leaf sources from linkage source keys", () => {
      const keys = getLinkageSourceKeys({
        linkage: {
          rules: [
            {
              id: "R1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "group",
                  logic: "all",
                  children: [
                    {
                      kind: "leaf",
                      sourceKey: "amount",
                      operator: "notEmpty"
                    },
                    {
                      kind: "leaf",
                      sourceKey: "$user.departmentId",
                      operator: "eq",
                      value: "dept-1"
                    }
                  ]
                }
              },
              actions: [{ type: "require" }]
            }
          ]
        }
      });

      // The context path re-evaluates with the scope, not via a field's
      // onChangeListenTo — only the real form key is tracked.
      expect(keys).toEqual(["amount"]);
    });

    it("derives $vars from schema variable defaults", () => {
      const schema = makeSchema([makeField("a")]);
      schema.variables = [
        {
          id: "v1",
          name: "threshold",
          type: "number",
          defaultValue: 5
        },
        {
          id: "v2",
          name: "blank",
          type: "string"
        }
      ];

      expect(deriveEvaluationVariables(schema)).toEqual({ threshold: 5, blank: undefined });
    });
  });

  describe("state lane — script actions", () => {
    it("applies the returned state patch from a script body", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "trigger",
                  operator: "notEmpty"
                }
              },
              actions: [
                {
                  type: "script",
                  source: "return { hidden: field.trigger === \"off\", value: field.trigger + \"!\" };"
                }
              ]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { trigger: "on" })).toMatchObject({
        hidden: false,
        assigned: true,
        assignedValue: "on!"
      });

      expect(evaluateLinkage(field, { trigger: "off" })).toMatchObject({
        hidden: true,
        assigned: true,
        assignedValue: "off!"
      });
    });

    it("treats a void return as no-op", () => {
      const field = makeField("target", {
        linkage: {
          defaults: { hidden: true },
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "trigger",
                  operator: "notEmpty"
                }
              },
              actions: [{ type: "script", source: "/* nothing */" }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { trigger: "any" }).hidden).toBe(true);
    });

    it("treats a truthy non-object return as no patch instead of crashing", () => {
      // `return true;` is a plausible slip for `return { hidden: true }` — the
      // `in` operator on a primitive would throw mid-render without the guard.
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: { kind: "condition", condition: { kind: "expression", source: "true" } },
              actions: [{ type: "script", source: "return true;" }]
            }
          ]
        }
      });

      expect(() => evaluateLinkage(field, {})).not.toThrow();
      expect(evaluateLinkage(field, {})).toMatchObject({ hidden: false, assigned: false });
    });

    it("suppresses a script value patch on a non-keyed-leaf node", () => {
      // A subform's own script returning { value } computes an assignment no
      // downstream consumer can apply (applyScopedAssignments walks leaf
      // fields only) — the evaluator drops it so assigned ⇒ keyed leaf holds.
      const subform: Block = {
        id: "Sub_1",
        type: "subform",
        variant: "stack",
        key: "lines",
        template: [],
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: { kind: "condition", condition: { kind: "expression", source: "true" } },
              actions: [{ type: "script", source: "return { value: [], hidden: true };" }]
            }
          ]
        }
      };

      const state = evaluateLinkage(subform, {});

      expect(state.assigned).toBe(false);
      expect(state.assignedValue).toBeUndefined();
      // The state half of the patch still applies — containers may be hidden.
      expect(state.hidden).toBe(true);
    });
  });

  describe("malformed schema resilience", () => {
    it("skips a condition rule whose trigger or condition is structurally missing", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: { kind: "condition" },
              actions: [{ type: "hide" }]
            },
            { id: "Rule_2", actions: [{ type: "hide" }] }
          ] as never
        }
      });

      expect(() => evaluateLinkage(field, {})).not.toThrow();
      expect(evaluateLinkage(field, {}).hidden).toBe(false);
    });

    it("treats a group without a children array as non-matching", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: { kind: "condition", condition: { kind: "group", logic: "all" } as never },
              actions: [{ type: "hide" }]
            }
          ]
        }
      });

      expect(() => evaluateLinkage(field, {})).not.toThrow();
      expect(evaluateLinkage(field, {}).hidden).toBe(false);
    });

    it("collects no source keys from a structurally malformed condition tree", () => {
      const keys = getLinkageSourceKeys({
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: { kind: "condition", condition: { kind: "group", children: null } as never },
              actions: [{ type: "require" }]
            },
            {
              id: "Rule_2",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: null,
                  operator: "eq"
                } as never
              },
              actions: [{ type: "require" }]
            }
          ]
        }
      });

      expect(keys).toEqual([]);
    });
  });

  describe("state lane — assign expressions", () => {
    it("evaluates the expression source to compute the assigned value", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "base",
                  operator: "notEmpty"
                }
              },
              actions: [{ type: "assign", value: { kind: "expression", source: "field.base + field.tax" } }]
            }
          ]
        }
      });

      expect(evaluateLinkage(field, { base: 100, tax: 13 }).assignedValue).toBe(113);
    });
  });

  describe("default evaluator failure handling", () => {
    it("returns false on every evaluation of an uncompilable expression", () => {
      expect(defaultEvaluateExpression("not valid js (", { a: 1 })).toBe(false);
      expect(defaultEvaluateExpression("not valid js (", { a: 2 })).toBe(false);
    });

    it("returns undefined on every evaluation of an uncompilable assign expression", () => {
      expect(defaultEvaluateAssignExpression("also not valid js (", {})).toBeUndefined();
      expect(defaultEvaluateAssignExpression("also not valid js (", {})).toBeUndefined();
    });

    it("returns false rather than throw on a runtime error inside an expression", () => {
      // Compiles fine, throws at run time (member access on undefined).
      expect(defaultEvaluateExpression("field.missing.deeper === 1", {})).toBe(false);
    });

    it("rejects statement blocks in the expression lane", () => {
      // `return (...)` wrapping makes a statement block a syntax error — the
      // expression lane must not silently accept script-style sources.
      expect(defaultEvaluateAssignExpression("const x = 1; x", { a: 1 })).toBeUndefined();
    });
  });

  describe("matchLeaf operator edge cases", () => {
    it("treats an empty expected value as non-matching for every ordered operator", () => {
      // An unfilled condition (`gt` with value "") must not behave as `gt 0`.
      for (const operator of ["gt", "gte", "lt", "lte"] as const) {
        expect(matchLeaf(leafOf(operator, ""), { v: 10 })).toBe(false);
        expect(matchLeaf(leafOf(operator), { v: 10 })).toBe(false);
      }
    });

    it("compares numeric strings numerically for ordered operators", () => {
      expect(matchLeaf(leafOf("gt", 5), { v: "10" })).toBe(true);
      // Lexicographic comparison would say "10" < "9"; numeric must win.
      expect(matchLeaf(leafOf("gt", "9"), { v: "10" })).toBe(true);
    });

    it("orders the texts of the date controls chronologically", () => {
      expect(matchLeaf(leafOf("gt", "2026-01-01"), { v: "2026-05-01" })).toBe(true);
      expect(matchLeaf(leafOf("lt", "2026-01-01"), { v: "2026-05-01" })).toBe(false);
      expect(matchLeaf(leafOf("gte", "2026-05-01"), { v: "2026-05-01" })).toBe(true);
      expect(matchLeaf(leafOf("lte", "2026-Q2"), { v: "2026-Q1" })).toBe(true);
      expect(matchLeaf(leafOf("gt", "2026-05-01 09:00:00"), { v: "2026-05-01 10:30:00" })).toBe(true);
    });

    it("never orders texts that are neither numbers nor dates", () => {
      expect(matchLeaf(leafOf("gt", "a"), { v: "b" })).toBe(false);
      expect(matchLeaf(leafOf("gt", 5), { v: "2026-05-01" })).toBe(false);
    });

    it("matches cross-type equality through string coercion", () => {
      expect(matchLeaf(leafOf("eq", 5), { v: "5" })).toBe(true);
      expect(matchLeaf(leafOf("eq", "5"), { v: 5 })).toBe(true);
    });

    it("treats NaN as equal to itself (Object.is semantics)", () => {
      expect(matchLeaf(leafOf("eq", NaN), { v: NaN })).toBe(true);
    });

    it("returns true for ne when exactly one operand is nullish", () => {
      expect(matchLeaf(leafOf("ne", "x"), {})).toBe(true);
      expect(matchLeaf(leafOf("ne", null), { v: "x" })).toBe(true);
    });

    it("never matches eq on an array or object source", () => {
      // There is no single-value identity for arrays / objects; `contains` is
      // the array operator.
      expect(matchLeaf(leafOf("eq", [1]), { v: [1] })).toBe(false);
      expect(matchLeaf(leafOf("eq", "x"), { v: { x: 1 } })).toBe(false);
    });

    it("returns false for contains on a null source", () => {
      expect(matchLeaf(leafOf("contains", "x"), { v: null })).toBe(false);
    });

    it("returns false for contains on a numeric source", () => {
      expect(matchLeaf(leafOf("contains", 2), { v: 123 })).toBe(false);
    });

    it("matches contains on an array source with loose equality", () => {
      expect(matchLeaf(leafOf("contains", 5), { v: ["5"] })).toBe(true);
    });

    it("treats a plain object as non-empty for empty and notEmpty", () => {
      expect(matchLeaf(leafOf("empty"), { v: {} })).toBe(false);
      expect(matchLeaf(leafOf("notEmpty"), { v: {} })).toBe(true);
    });

    it("matches empty on a whitespace-only source", () => {
      // Trimmed emptiness (the Go `isEmptyFormValue` lockstep) applies to the
      // operators too, not just `required`.
      expect(matchLeaf(leafOf("empty"), { v: "  " })).toBe(true);
      expect(matchLeaf(leafOf("notEmpty"), { v: "  " })).toBe(false);
    });
  });

  describe("effect lane — pure helpers", () => {
    const evaluators = resolveLinkageEvaluators();

    it("collects only condition-triggered rules carrying effect actions", () => {
      const schema = makeSchema([
        makeField("a", {
          linkage: {
            rules: [
              {
                id: "Rule_state",
                trigger: {
                  kind: "condition",
                  condition: {
                    kind: "leaf",
                    sourceKey: "b",
                    operator: "eq",
                    value: "1"
                  }
                },
                actions: [{ type: "hide" }]
              },
              {
                id: "Rule_effect",
                trigger: {
                  kind: "condition",
                  condition: {
                    kind: "leaf",
                    sourceKey: "b",
                    operator: "eq",
                    value: "2"
                  }
                },
                actions: [
                  { type: "hide" },
                  { type: "alert", message: { kind: "literal", value: "hey" } }
                ]
              },
              {
                id: "Rule_change",
                trigger: { kind: "change" },
                actions: [{ type: "alert", message: { kind: "literal", value: "changed" } }]
              }
            ]
          }
        })
      ]);

      const collected = collectConditionEffectRules(schema);

      // Only Rule_effect: state-only and edge-triggered rules are excluded; the
      // collected entry carries the effect actions, the condition's source keys,
      // and default `retrigger: "edge"`.
      expect(collected).toEqual([
        {
          ruleId: "Rule_effect",
          ownerId: "Field_a",
          condition: {
            kind: "leaf",
            sourceKey: "b",
            operator: "eq",
            value: "2"
          },
          sourceKeys: ["b"],
          // A leaf condition is enumerable, so the `always` tracker diffs its
          // keys rather than the whole values object.
          opaque: false,
          retrigger: "edge",
          actions: [{ type: "alert", message: { kind: "literal", value: "hey" } }]
        }
      ]);
    });

    it("collects an 'always' condition rule with the group's source keys", () => {
      const alert = {
        type: "alert",
        message: { kind: "literal", value: "hey" }
      } as const;
      const rules = collectConditionEffectRules(makeSchema([
        makeField("a", {
          linkage: {
            rules: [
              {
                id: "Rule_always",
                trigger: {
                  kind: "condition",
                  retrigger: "always",
                  condition: {
                    kind: "group",
                    logic: "all",
                    children: [
                      {
                        kind: "leaf",
                        sourceKey: "b",
                        operator: "gt",
                        value: 1
                      },
                      {
                        kind: "leaf",
                        sourceKey: "c",
                        operator: "lt",
                        value: 9
                      }
                    ]
                  }
                },
                actions: [alert]
              }
            ]
          }
        })
      ]));

      expect(rules[0]?.sourceKeys).toEqual(["b", "c"]);
      expect(rules[0]?.retrigger).toBe("always");
      expect(rules[0]?.actions).toEqual([alert]);
    });

    it("collects a form-scope expression rule with the empty sourceKeys contract", () => {
      // Form-scope condition rules join the root scope's inventory ahead of
      // field rules; an expression condition is opaque, so it advertises no
      // source keys and the runtime re-evaluates it on any value change.
      const schema = makeSchema([makeField("x")]);
      schema.linkage = {
        rules: [
          {
            id: "Rule_form",
            trigger: { kind: "condition", condition: { kind: "expression", source: "$form.x > 1" } },
            actions: [{ type: "alert", message: { kind: "literal", value: "hi" } }]
          }
        ]
      };

      const collected = collectConditionEffectRules(schema);

      expect(collected).toHaveLength(1);
      expect(collected[0]).toMatchObject({
        ruleId: "Rule_form",
        sourceKeys: [],
        actions: [{ type: "alert", message: { kind: "literal", value: "hi" } }]
      });
    });

    it("evaluates condition-effect truths positionally", () => {
      const rules = collectConditionEffectRules(makeSchema([
        makeField("a", {
          linkage: {
            rules: [
              {
                id: "R",
                trigger: {
                  kind: "condition",
                  condition: {
                    kind: "leaf",
                    sourceKey: "b",
                    operator: "gt",
                    value: 10
                  }
                },
                actions: [{ type: "submit" }]
              }
            ]
          }
        })
      ]));

      expect(evaluateConditionEffectTruths(rules, { b: 20 }, evaluators)).toEqual([true]);
      expect(evaluateConditionEffectTruths(rules, { b: 5 }, evaluators)).toEqual([false]);
    });

    it("collects a field's effect sequences for a given event kind", () => {
      const rules: FieldLinkageRule[] = [
        {
          id: "R1",
          trigger: { kind: "change" },
          actions: [
            {
              type: "set_fields",
              assignments: [{ targetKey: "x", value: { kind: "literal", value: 1 } }]
            },
            { type: "submit" }
          ]
        },
        {
          id: "R2",
          trigger: { kind: "blur" },
          actions: [{ type: "reset" }]
        }
      ];

      expect(getTriggerEffectSequences(rules, "change")).toEqual([
        {
          ruleId: "R1",
          actions: [
            {
              type: "set_fields",
              assignments: [{ targetKey: "x", value: { kind: "literal", value: 1 } }]
            },
            { type: "submit" }
          ]
        }
      ]);
      expect(getTriggerEffectSequences(rules, "blur")).toEqual([
        {
          ruleId: "R2",
          actions: [{ type: "reset" }]
        }
      ]);
      expect(getTriggerEffectSequences(rules, "focus")).toEqual([]);
    });

    it("reports the field-event kinds a field listens for", () => {
      const rules: FieldLinkageRule[] = [
        {
          id: "R1",
          trigger: { kind: "change" },
          actions: [{ type: "submit" }]
        },
        {
          id: "R2",
          trigger: { kind: "click" },
          actions: [{ type: "reset" }]
        },
        {
          id: "R3",
          trigger: {
            kind: "condition",
            condition: {
              kind: "leaf",
              sourceKey: "b",
              operator: "eq",
              value: "1"
            }
          },
          actions: [{ type: "alert", message: { kind: "literal", value: "x" } }]
        }
      ];

      const kinds = getFieldEventTriggerKinds(rules);
      expect([...kinds].toSorted()).toEqual(["change", "click"]);
    });
  });

  describe("evaluateRuntimeStates", () => {
    it("derives one state per root-scope node, keyed by node id", () => {
      const states = evaluateRuntimeStates(statesSchema(), { status: "off" });

      expect(states.Field_target).toMatchObject({ hidden: true });
      expect(states.Field_status).toEqual({
        hidden: false,
        disabled: false,
        required: false,
        assigned: false
      });
      // The subform node itself lives in the root scope and gets an entry.
      expect(states.Sub_lines).toBeDefined();
    });

    it("skips subform-template nodes (rows are evaluated per row, not here)", () => {
      const states = evaluateRuntimeStates(statesSchema(), {});

      // Including the template would key every row's state under the one
      // shared template node id; the per-row controllers own that scope.
      expect(states.Field_row_note).toBeUndefined();
    });
  });

  describe("field permission clamp", () => {
    it("keeps a visible-clamped field read-only even when enable and show rules fire", () => {
      const field = fieldWithRule("target", "type", [{ type: "enable" }, { type: "show" }]);

      const state = evaluateLinkage(field, { type: "1" }, { fieldPermissions: { target: "visible" } });

      expect(state.disabled, "a non-writable clamp must win over a fired enable rule").toBe(true);
      expect(state.hidden, "visible keeps the field mounted").toBe(false);
    });

    it("suppresses linkage require and assign on a visible-clamped field", () => {
      const field = fieldWithRule("target", "type", [
        { type: "require" },
        { type: "assign", value: { kind: "literal", value: "A001" } }
      ]);

      const state = evaluateLinkage(field, { type: "1" }, { fieldPermissions: { target: "visible" } });

      expect(state.required, "a non-writable field is never required").toBe(false);
      expect(state.assigned, "no phantom edit may land in a non-writable field").toBe(false);
      expect(state.assignedValue, "the suppressed assignment carries no value").toBeUndefined();
    });

    it("hides a hidden-clamped field even when a show rule fires", () => {
      const field = makeField("target", {
        linkage: {
          defaults: { hidden: true },
          rules: [
            {
              id: "Rule_show",
              trigger: leafTrigger("type"),
              actions: [{ type: "show" }]
            }
          ]
        }
      });

      const state = evaluateLinkage(field, { type: "1" }, { fieldPermissions: { target: "hidden" } });

      expect(state.hidden, "the hidden clamp must win over a fired show rule").toBe(true);
      expect(state.disabled, "a hidden-clamped field is also non-writable").toBe(true);
    });

    it("keeps a required clamp over a fired optional rule and stays writable", () => {
      const field = makeField("target", {
        linkage: {
          defaults: { required: true },
          rules: [
            {
              id: "Rule_optional",
              trigger: leafTrigger("type"),
              actions: [{ type: "optional" }]
            }
          ]
        }
      });

      const state = evaluateLinkage(field, { type: "1" }, { fieldPermissions: { target: "required" } });

      expect(state.required, "the required clamp must win over a fired optional rule").toBe(true);
      expect(state.disabled, "a required clamp keeps the field writable").toBe(false);
    });

    it("lets linkage narrow within an editable clamp", () => {
      const field = fieldWithRule("target", "type", [{ type: "hide" }]);

      const state = evaluateLinkage(field, { type: "1" }, { fieldPermissions: { target: "editable" } });

      expect(state.hidden, "editable grants no wider state than no clamp — the hide rule still applies").toBe(true);
    });

    it("preserves the un-clamped state reference for editable and unlisted keys", () => {
      const field = makeField("target");

      expect(
        evaluateLinkage(field, {}, { fieldPermissions: { target: "editable" } }),
        "editable must not mint a new state object (reference stabilization relies on identity)"
      ).toBe(emptyRuntimeState);
      expect(
        evaluateLinkage(field, {}, { fieldPermissions: { other: "hidden" } }),
        "a key without a clamp entry stays untouched"
      ).toBe(emptyRuntimeState);
    });

    it("never reads a clamp off the Object prototype for a prototype-named key", () => {
      const field = makeField("constructor");

      const state = evaluateLinkage(field, {}, { fieldPermissions: {} });

      expect(state, "a map without an own 'constructor' entry must not clamp the field").toBe(emptyRuntimeState);
    });

    it("clamps root-scope nodes by key in evaluateRuntimeStates, subform included", () => {
      const states = evaluateRuntimeStates(statesSchema(), { status: "on" }, {
        fieldPermissions: { target: "visible", lines: "hidden" }
      });

      expect(states.Field_target, "the visible-clamped root field renders read-only").toMatchObject({
        hidden: false,
        disabled: true
      });
      expect(states.Sub_lines, "the keyed subform is clamped whole").toMatchObject({
        hidden: true,
        disabled: true
      });
    });
  });

  describe("source tracking", () => {
    it("lists sources only for condition rules with a state action", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_state",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "a",
                  operator: "eq",
                  value: "1"
                }
              },
              actions: [{ type: "hide" }]
            },
            {
              id: "Rule_effect_only",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "b",
                  operator: "eq",
                  value: "1"
                }
              },
              actions: [{ type: "alert", message: { kind: "literal", value: "hi" } }]
            }
          ]
        }
      });

      // `a` drives derived state (re-validation); `b` only feeds an effect, so it
      // is not a validation dependency.
      expect(getLinkageSourceKeys(field)).toEqual(["a"]);
    });
  });

  describe("default helpers", () => {
    it("derives default values from keyed fields and initial values", () => {
      const schema = makeSchema([makeField("name"), makeField("code")]);

      expect(deriveDefaultValues(schema, { code: "A001" })).toEqual({
        name: "",
        code: "A001"
      });
    });

    it("treats nullish, empty strings, and empty arrays as empty values", () => {
      const empty: unknown = undefined;
      expect(isEmptyRuntimeValue(empty)).toBe(true);
      expect(isEmptyRuntimeValue(null)).toBe(true);
      expect(isEmptyRuntimeValue("")).toBe(true);
      expect(isEmptyRuntimeValue([])).toBe(true);
      expect(isEmptyRuntimeValue(false)).toBe(false);
      expect(isEmptyRuntimeValue(0)).toBe(false);
    });

    it("treats an all-blank array as empty so a cleared date range is not mistaken for filled", () => {
      // A RangePicker cleared back to `["", ""]` must read as empty for both
      // `required` and the `empty` / `notEmpty` operators.
      expect(isEmptyRuntimeValue(["", ""])).toBe(true);
      expect(isEmptyRuntimeValue([null, undefined])).toBe(true);
      expect(isEmptyRuntimeValue(["2026-01-01", ""])).toBe(false);
      expect(isEmptyRuntimeValue([0])).toBe(false);
      expect(isEmptyRuntimeValue(["a"])).toBe(false);
    });

    it("treats a whitespace-only string as empty, in lockstep with the Go isEmptyFormValue", () => {
      // Both sides trim: a whitespace-only value must fail `required` on the
      // client instead of passing here and bouncing off the server.
      expect(isEmptyRuntimeValue(" ")).toBe(true);
      expect(isEmptyRuntimeValue("\t\n")).toBe(true);
      expect(isEmptyRuntimeValue([" ", ""])).toBe(true);
      expect(isEmptyRuntimeValue(" a ")).toBe(false);
    });
  });

  describe("validateLinkageSchema", () => {
    const assignAction = { type: "assign", value: { kind: "literal", value: "x" } } as const;

    describe("default-hidden reachability", () => {
      it("warns when a default-hidden block has no show rule", () => {
        const schema = makeSchema([makeField("a", { linkage: { defaults: { hidden: true }, rules: [] } })]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "default_hidden_unreachable",
          path: "node[Field_a].linkage.defaults.hidden",
          severity: "warning"
        }));
      });

      it("stays silent when one of the block's rules can show it", () => {
        const schema = makeSchema([
          makeField("b"),
          makeField("a", {
            linkage: {
              defaults: { hidden: true },
              rules: [
                {
                  id: "Rule_1",
                  trigger: {
                    kind: "condition",
                    condition: {
                      kind: "leaf",
                      sourceKey: "b",
                      operator: "eq",
                      value: "1"
                    }
                  },
                  actions: [{ type: "show" }]
                }
              ]
            }
          })
        ]);

        expect(codesOf(validateLinkageSchema(schema).issues)).not.toContain("default_hidden_unreachable");
      });

      it("stays silent for a visible-by-default block", () => {
        const schema = makeSchema([makeField("a", { linkage: { rules: [] } })]);

        expect(codesOf(validateLinkageSchema(schema).issues)).not.toContain("default_hidden_unreachable");
      });
    });

    describe("malformed payloads", () => {
      it("flags a null rule entry instead of crashing", () => {
        const schema = makeSchema([makeField("a", { linkage: { rules: [null] } as unknown as FieldLinkage })]);

        const { issues } = validateLinkageSchema(schema);

        expect(issues).toContainEqual(expect.objectContaining({
          code: "rule_malformed",
          path: "node[Field_a].linkage.rules[0]",
          severity: "error"
        }));
      });

      it("flags a non-array rules payload", () => {
        const schema = makeSchema([makeField("a", { linkage: { rules: 42 } as unknown as FieldLinkage })]);

        expect(codesOf(validateLinkageSchema(schema).issues)).toContain("rules_not_array");
      });

      it("flags a non-object linkage payload", () => {
        const schema = makeSchema([makeField("a", { linkage: 42 as unknown as FieldLinkage })]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "linkage_malformed",
          path: "node[Field_a].linkage"
        }));
      });

      it("flags a null action under a condition trigger without crashing the state scan", () => {
        // The value-writing scan over `actions` must only see entries that
        // passed the object guard — `[null]` used to crash `isStateAction`.
        const schema = makeSchema([
          makeField("b"),
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: leafTrigger("b"),
                  actions: [null, { type: "hide" }]
                }
              ]
            } as unknown as FieldLinkage
          })
        ]);

        const { issues } = validateLinkageSchema(schema);

        expect(issues).toContainEqual(expect.objectContaining({
          code: "action_malformed",
          path: "node[Field_a].linkage.rules[0].actions[0]",
          ruleId: "Rule_1"
        }));
      });

      it("flags a condition trigger missing its condition and registers no edges", () => {
        // `{ kind: "condition" }` with no condition used to flow into the edge
        // collector and crash on `condition.kind`.
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "condition" },
                  actions: [assignAction]
                }
              ]
            } as unknown as FieldLinkage
          })
        ]);

        const { issues } = validateLinkageSchema(schema);

        expect(issues).toContainEqual(expect.objectContaining({
          code: "condition_malformed",
          path: "node[Field_a].linkage.rules[0].trigger.condition"
        }));
        expect(codesOf(issues)).not.toContain("cycle_detected");
      });

      it("flags a null trigger", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: null,
                  actions: [{ type: "submit" }]
                }
              ]
            } as unknown as FieldLinkage
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "trigger_malformed",
          path: "node[Field_a].linkage.rules[0].trigger"
        }));
      });

      it("flags an unknown condition kind", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "condition", condition: { kind: "weird" } },
                  actions: [{ type: "show" }]
                }
              ]
            } as unknown as FieldLinkage
          })
        ]);

        expect(codesOf(validateLinkageSchema(schema).issues)).toContain("condition_kind_invalid");
      });

      it("flags a malformed action value", () => {
        const schema = makeSchema([
          makeField("b"),
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: leafTrigger("b"),
                  actions: [{ type: "assign", value: 42 }]
                }
              ]
            } as unknown as FieldLinkage
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "value_malformed",
          path: "node[Field_a].linkage.rules[0].actions[0].value"
        }));
      });

      it("flags a missing rule id and still validates the rest of the rule", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [{ trigger: { kind: "change" }, actions: [{ type: "hide" }] }]
            } as unknown as FieldLinkage
          })
        ]);

        const { issues } = validateLinkageSchema(schema);

        expect(issues).toContainEqual(expect.objectContaining({
          code: "id_required",
          path: "node[Field_a].linkage.rules[0].id"
        }));
        expect(issues).toContainEqual(expect.objectContaining({ code: "state_action_on_edge_trigger" }));
      });
    });

    describe("structural rules", () => {
      it("rejects a change trigger on a non-keyed field", () => {
        // A non-keyed block (button / divider) has no onChange hook, so a `change`
        // trigger would never fire at runtime — reject it rather than no-op.
        const button: ButtonField = {
          id: "Btn",
          type: "button",
          label: "提交",
          linkage: {
            rules: [
              {
                id: "Rule_1",
                trigger: { kind: "change" },
                actions: [{ type: "alert", message: { kind: "literal", value: "x" } }]
              }
            ]
          }
        };

        expect(validateLinkageSchema(makeSchema([button])).issues).toContainEqual(expect.objectContaining({
          code: "trigger_requires_keyed_leaf",
          path: "node[Btn].linkage.rules[0].trigger.kind",
          severity: "error"
        }));
      });

      it("allows a change trigger on a keyed leaf field", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change" },
                  actions: [{ type: "alert", message: { kind: "literal", value: "x" } }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });

      it("rejects an unknown leaf operator", () => {
        const schema = makeSchema([
          makeField("a"),
          makeField("b", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: {
                    kind: "condition",
                    condition: {
                      kind: "leaf",
                      sourceKey: "a",
                      // @ts-expect-error — exercising the runtime validator
                      operator: "bogus"
                    }
                  },
                  actions: [{ type: "show" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "operator_invalid",
          path: "node[Field_b].linkage.rules[0].trigger.condition.operator"
        }));
      });

      it("rejects a keyed-only action on a non-keyed block", () => {
        const button: ButtonField = {
          id: "Field_btn",
          type: "button",
          linkage: {
            rules: [
              {
                id: "Rule_1",
                trigger: {
                  kind: "condition",
                  condition: {
                    kind: "leaf",
                    sourceKey: "src",
                    operator: "notEmpty"
                  }
                },
                actions: [{ type: "require" }]
              }
            ]
          }
        };
        const schema: RuntimeSchema = {
          id: "Form_1",
          children: [button, makeField("src")]
        };

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "action_requires_keyed_leaf",
          severity: "error"
        }));
      });

      it("rejects a state action on an edge (event) trigger", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change" },
                  actions: [{ type: "hide" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "state_action_on_edge_trigger",
          path: "node[Field_a].linkage.rules[0].actions[0].type",
          severity: "error"
        }));
      });

      it("rejects a form-lifecycle trigger on a field rule", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "load" },
                  actions: [{ type: "submit" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "trigger_kind_invalid",
          path: "node[Field_a].linkage.rules[0].trigger.kind"
        }));
      });

      it("rejects an unknown alert level", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "click" },
                  actions: [
                    {
                      type: "alert",
                      // @ts-expect-error — exercising the runtime validator
                      level: "fatal",
                      message: { kind: "literal", value: "x" }
                    }
                  ]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "alert_level_invalid",
          path: "node[Field_a].linkage.rules[0].actions[0].level"
        }));
      });

      it("rejects an unknown retrigger value", () => {
        const schema = makeSchema([
          makeField("b"),
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: {
                    kind: "condition",
                    // @ts-expect-error — exercising the runtime validator
                    retrigger: "sometimes",
                    condition: {
                      kind: "leaf",
                      sourceKey: "b",
                      operator: "eq",
                      value: "1"
                    }
                  },
                  actions: [
                    {
                      type: "alert",
                      message: { kind: "literal", value: "x" }
                    }
                  ]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "retrigger_invalid",
          path: "node[Field_a].linkage.rules[0].trigger.retrigger",
          severity: "error"
        }));
      });

      it("rejects an api_call with a non-string resource", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "click" },
                  actions: [{ type: "api_call", request: { resource: 42, action: "do" } }]
                }
              ]
            } as unknown as FieldLinkage
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "request_malformed",
          path: "node[Field_a].linkage.rules[0].actions[0].request.resource",
          severity: "error"
        }));
      });
    });

    describe("authoring warnings (round-trip)", () => {
      it("warns on an empty actions array", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change" },
                  actions: []
                }
              ]
            }
          })
        ]);

        const { issues } = validateLinkageSchema(schema);

        expect(issues).toContainEqual(expect.objectContaining({
          code: "actions_empty",
          severity: "warning"
        }));
        expect(issues.every(issue => issue.severity === "warning")).toBe(true);
      });

      it("warns on an empty condition group", () => {
        // The editor never authors one; an imported schema can still carry it.
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: {
                    kind: "condition",
                    condition: {
                      kind: "group",
                      logic: "all",
                      children: []
                    }
                  },
                  actions: [{ type: "show" }]
                }
              ]
            }
          })
        ]);

        const { issues } = validateLinkageSchema(schema);

        expect(issues).toContainEqual(expect.objectContaining({
          code: "condition_group_empty",
          severity: "warning"
        }));
        expect(issues.every(issue => issue.severity === "warning")).toBe(true);
      });

      it("warns on an empty expression source", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "condition", condition: { kind: "expression", source: "" } },
                  actions: [{ type: "show" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "source_empty",
          severity: "warning"
        }));
      });

      it("warns on a set_fields targeting an unknown key and carries the rule id", () => {
        // Deleting a field after a rule referenced it is legitimate
        // mid-authoring state — it must survive export → import.
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change" },
                  actions: [
                    {
                      type: "set_fields",
                      assignments: [{ targetKey: "ghost", value: { kind: "literal", value: 1 } }]
                    }
                  ]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "target_key_unresolved",
          ruleId: "Rule_1",
          severity: "warning"
        }));
      });

      it("warns on an empty set_fields target", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change" },
                  actions: [
                    {
                      type: "set_fields",
                      assignments: [{ targetKey: "", value: { kind: "literal", value: "" } }]
                    }
                  ]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "target_key_empty",
          severity: "warning"
        }));
      });

      it("warns on a set_variable with a blank variable name", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change" },
                  actions: [
                    {
                      type: "set_variable",
                      variable: "",
                      value: { kind: "literal", value: 1 }
                    }
                  ]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "variable_empty",
          severity: "warning"
        }));
      });

      it("warns on a refresh_data_source with a blank data source id", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change" },
                  actions: [{ type: "refresh_data_source", dataSourceId: "" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "data_source_id_empty",
          severity: "warning"
        }));
      });

      it("accepts a refresh_data_source with a non-empty data source id", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change" },
                  actions: [{ type: "refresh_data_source", dataSourceId: "ds1" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });

      it("warns on an api_call with a blank resource", () => {
        // The editor seeds api_call with `{ resource: "", action: "" }`.
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "click" },
                  actions: [{ type: "api_call", request: { resource: "", action: "do" } }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "request_incomplete",
          severity: "warning"
        }));
      });

      it("warns on a retrigger configured on an edge-triggered rule", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change", retrigger: "always" } as unknown as FieldLinkageRule["trigger"],
                  actions: [
                    {
                      type: "alert",
                      message: { kind: "literal", value: "x" }
                    }
                  ]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "retrigger_ignored",
          severity: "warning"
        }));
      });

      it("accepts a retrigger on a condition-triggered effect", () => {
        const schema = makeSchema([
          makeField("b"),
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: {
                    kind: "condition",
                    retrigger: "always",
                    condition: {
                      kind: "leaf",
                      sourceKey: "b",
                      operator: "eq",
                      value: "1"
                    }
                  },
                  actions: [
                    {
                      type: "alert",
                      message: { kind: "literal", value: "x" }
                    }
                  ]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });
    });

    describe("cycles and self-reference", () => {
      it("reports a cycle between mutually assigning fields", () => {
        const schema = makeSchema([
          fieldWithRule("a", "b", [assignAction]),
          fieldWithRule("b", "a", [assignAction])
        ]);

        const { issues } = validateLinkageSchema(schema);

        expect(issues).toContainEqual(expect.objectContaining({
          code: "cycle_detected",
          severity: "error",
          message: "联动规则存在循环依赖：b -> a -> b"
        }));
      });

      it("reports a three-node assign cycle with the full chain", () => {
        const schema = makeSchema([
          fieldWithRule("a", "b", [assignAction]),
          fieldWithRule("b", "c", [assignAction]),
          fieldWithRule("c", "a", [assignAction])
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "cycle_detected",
          message: "联动规则存在循环依赖：b -> a -> c -> b"
        }));
      });

      it("allows mutual references between level-stable state rules", () => {
        // a hides on b and b hides on a: nothing writes a value, so the state
        // fold is a pure function of the values — no feedback loop exists.
        const schema = makeSchema([
          fieldWithRule("a", "b", [{ type: "hide" }]),
          fieldWithRule("b", "a", [{ type: "hide" }])
        ]);

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });

      it("allows a self-referential condition on a level-stable rule", () => {
        // "Require self while self is empty" reads the field's value without
        // writing it back — legal and useful.
        const field = makeField("a", {
          linkage: {
            rules: [
              {
                id: "Rule_1",
                trigger: {
                  kind: "condition",
                  condition: {
                    kind: "leaf",
                    sourceKey: "a",
                    operator: "empty"
                  }
                },
                actions: [{ type: "require" }]
              }
            ]
          }
        });

        expect(validateLinkageSchema(makeSchema([field])).issues).toEqual([]);
      });

      it("rejects a self-referential condition on an assign rule", () => {
        const schema = makeSchema([fieldWithRule("a", "a", [assignAction])]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "self_reference",
          path: "node[Field_a].linkage.rules[0].trigger.condition",
          severity: "error"
        }));
      });

      it("rejects a self-referential condition on a script rule", () => {
        const schema = makeSchema([fieldWithRule("a", "a", [{ type: "script", source: "return { value: 1 };" }])]);

        expect(codesOf(validateLinkageSchema(schema).issues)).toContain("self_reference");
      });

      it("rejects a set_fields that always-retriggers into its own condition source", () => {
        // Reads `a`, writes `a`, re-fires on every `a` change while the
        // condition holds — the same unbounded loop as a self-assign, with a
        // statically known target.
        const schema = makeSchema([fieldWithAlwaysRule("a", "a", [setFieldAction("a")])]);

        expect(codesOf(validateLinkageSchema(schema).issues)).toContain("self_reference");
      });

      it("reports a cycle between mutually always-retriggering set_fields rules", () => {
        const schema = makeSchema([
          fieldWithAlwaysRule("a", "b", [setFieldAction("a")]),
          fieldWithAlwaysRule("b", "a", [setFieldAction("b")])
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "cycle_detected",
          severity: "error"
        }));
      });

      it("allows a rising-edge set_fields back into its own condition source", () => {
        // The default retrigger fires once per false→true transition and
        // settles — no edge, no error.
        const schema = makeSchema([fieldWithRule("a", "a", [setFieldAction("a")])]);

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });

      it("allows a self-referential source key on an effect-only rule", () => {
        const schema = makeSchema([fieldWithRule("a", "a", [{ type: "alert", message: { kind: "literal", value: "self" } }])]);

        // "when my own value == x → alert" is legitimate; no self-reference error.
        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });

      it("does not build a state edge for an effect-only condition rule", () => {
        // a→b and b→a, but both are effect-only condition rules — no state cycle.
        const schema = makeSchema([
          fieldWithRule("a", "b", [{ type: "alert", message: { kind: "literal", value: "x" } }]),
          fieldWithRule("b", "a", [{ type: "alert", message: { kind: "literal", value: "y" } }])
        ]);

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });

      it("keeps identical keys in different scopes out of each other's cycles", () => {
        // Root `a` assigns from root `b`; row-scope `b` assigns from row-scope
        // `a`. Without `scope::key` namespacing these edges would join into a
        // false a ↔ b cycle.
        const schema: RuntimeSchema = {
          id: "Form_1",
          children: [
            makeField("b"),
            fieldWithRule("a", "b", [assignAction]),
            {
              id: "Sub_1",
              type: "subform",
              variant: "stack",
              key: "lines",
              template: [
                makeField("a", { id: "Field_row_a" }),
                makeField("b", {
                  id: "Field_row_b",
                  linkage: {
                    rules: [
                      {
                        id: "Rule_row_b",
                        trigger: leafTrigger("a"),
                        actions: [assignAction]
                      }
                    ]
                  }
                })
              ]
            }
          ]
        };

        expect(codesOf(validateLinkageSchema(schema).issues)).not.toContain("cycle_detected");
      });

      it("strips the scope prefix from keys in a subform-scope cycle message", () => {
        const schema: RuntimeSchema = {
          id: "Form_1",
          children: [
            {
              id: "Sub_1",
              type: "subform",
              variant: "stack",
              key: "lines",
              template: [
                makeField("x", {
                  id: "Field_row_x",
                  linkage: {
                    rules: [
                      {
                        id: "Rule_x",
                        trigger: leafTrigger("y"),
                        actions: [assignAction]
                      }
                    ]
                  }
                }),
                makeField("y", {
                  id: "Field_row_y",
                  linkage: {
                    rules: [
                      {
                        id: "Rule_y",
                        trigger: leafTrigger("x"),
                        actions: [assignAction]
                      }
                    ]
                  }
                })
              ]
            }
          ]
        };

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "cycle_detected",
          message: "联动规则存在循环依赖：y -> x -> y"
        }));
      });
    });

    describe("set_fields targeting and action sequence validation", () => {
      it("accepts a set_fields targeting an existing writable same-scope key", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: { kind: "change" },
                  actions: [setFieldAction("b")]
                }
              ]
            }
          }),
          makeField("b")
        ]);

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });

      it("rejects set_fields targeting a subform or upload field", () => {
        const schema: RuntimeSchema = {
          id: "Form_1",
          children: [
            makeField("a", {
              linkage: {
                rules: [
                  {
                    id: "Rule_1",
                    trigger: { kind: "commit" },
                    actions: [
                      {
                        type: "set_fields",
                        assignments: [
                          { targetKey: "lines", value: { kind: "literal", value: [] } },
                          { targetKey: "files", value: { kind: "literal", value: [] } }
                        ]
                      }
                    ]
                  }
                ]
              }
            }),
            {
              id: "Sub_1",
              type: "subform",
              variant: "stack",
              key: "lines",
              template: [makeField("amount", { id: "Field_row_amount" })]
            },
            {
              id: "Upload_1",
              type: "upload",
              key: "files",
              label: "附件"
            }
          ]
        };

        const { issues } = validateLinkageSchema(schema);
        expect(issues.filter(issue => issue.code === "target_not_writable")).toHaveLength(2);
      });

      it("warns on duplicate targetKey inside set_fields and rejects empty assignments", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_dup",
                  trigger: { kind: "commit" },
                  actions: [
                    {
                      type: "set_fields",
                      assignments: [
                        { targetKey: "b", value: { kind: "literal", value: "1" } },
                        { targetKey: "b", value: { kind: "literal", value: "2" } }
                      ]
                    }
                  ]
                },
                {
                  id: "Rule_empty",
                  trigger: { kind: "commit" },
                  actions: [{ type: "set_fields", assignments: [] }]
                }
              ]
            }
          }),
          makeField("b")
        ]);

        const { issues } = validateLinkageSchema(schema);
        expect(issues).toContainEqual(expect.objectContaining({ code: "target_key_duplicate", ruleId: "Rule_dup" }));
        expect(issues).toContainEqual(expect.objectContaining({ code: "assignments_empty", ruleId: "Rule_empty" }));
      });

      it("validates commit trigger, event when guard, step outputs, and $steps references", () => {
        const validSchema = makeSchema([
          makeField("empNo", {
            linkage: {
              rules: [
                {
                  id: "Rule_lookup",
                  trigger: {
                    kind: "commit",
                    when: {
                      kind: "leaf",
                      sourceKey: "empNo",
                      operator: "notEmpty"
                    }
                  },
                  actions: [
                    {
                      type: "api_call",
                      request: {
                        resource: "hr/staff",
                        action: "find",
                        params: { code: { kind: "reference", path: "$form.empNo" } }
                      },
                      output: "res",
                      onError: "stop"
                    },
                    {
                      type: "select_record",
                      source: { kind: "reference", path: "$steps.res" },
                      output: "picked",
                      whenNone: "continue",
                      columns: [{ path: "name", label: "姓名" }]
                    },
                    {
                      type: "set_fields",
                      assignments: [{ targetKey: "staffName", value: { kind: "reference", path: "$steps.picked.name" } }]
                    }
                  ]
                }
              ]
            }
          }),
          makeField("staffName")
        ]);

        expect(validateLinkageSchema(validSchema).issues).toEqual([]);

        const invalidSchema = makeSchema([
          makeField("empNo", {
            linkage: {
              rules: [
                {
                  id: "Rule_bad_steps",
                  trigger: { kind: "commit" },
                  actions: [
                    {
                      type: "api_call",
                      request: {
                        resource: "hr/staff",
                        action: "find",
                        // Forward/self reference must fail.
                        params: { selfRef: { kind: "reference", path: "$steps.res.id" } }
                      },
                      output: "res",
                      onError: "bad" as unknown as "stop"
                    },
                    {
                      type: "select_record",
                      source: { kind: "reference", path: "$steps.missing" },
                      output: "res",
                      whenNone: "bad" as unknown as "stop"
                    },
                    {
                      type: "api_call",
                      request: { resource: "hr/staff", action: "extra" },
                      output: "1bad-name"
                    }
                  ]
                },
                {
                  id: "Rule_state_steps",
                  trigger: leafTrigger("empNo"),
                  actions: [{ type: "assign", value: { kind: "reference", path: "$steps.res.name" } }]
                }
              ]
            }
          }),
          {
            id: "Btn_1",
            type: "button",
            label: "Run",
            action: "button",
            linkage: {
              rules: [
                {
                  id: "Rule_btn_commit",
                  trigger: { kind: "commit" },
                  actions: [{ type: "submit" }]
                }
              ]
            }
          } as ButtonField
        ]);

        const codes = codesOf(validateLinkageSchema(invalidSchema).issues);
        expect(codes).toContain("step_output_unresolved");
        expect(codes).toContain("output_duplicate");
        expect(codes).toContain("output_invalid");
        expect(codes).toContain("on_error_invalid");
        expect(codes).toContain("when_none_invalid");
        expect(codes).toContain("source_scope_unknown");
        expect(codes).toContain("trigger_requires_keyed_leaf");
      });
    });

    describe("subform template scoping", () => {
      it("resolves a subform-template rule's source within its own scope", () => {
        const schema: RuntimeSchema = {
          id: "Form_1",
          children: [
            {
              id: "Sub_1",
              type: "subform",
              variant: "stack",
              key: "lines",
              template: [
                makeField("category"),
                makeField("note", {
                  linkage: {
                    rules: [
                      {
                        id: "Rule_1",
                        trigger: {
                          kind: "condition",
                          condition: {
                            kind: "leaf",
                            sourceKey: "category",
                            operator: "eq",
                            value: "other"
                          }
                        },
                        actions: [{ type: "show" }]
                      }
                    ]
                  }
                })
              ]
            }
          ]
        };

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });

      it("warns on a subform-template rule referencing a key from the outer scope", () => {
        const schema: RuntimeSchema = {
          id: "Form_1",
          children: [
            makeField("rootField"),
            {
              id: "Sub_1",
              type: "subform",
              variant: "stack",
              key: "lines",
              template: [
                makeField("note", {
                  linkage: {
                    rules: [
                      {
                        id: "Rule_1",
                        trigger: {
                          kind: "condition",
                          condition: {
                            kind: "leaf",
                            sourceKey: "rootField",
                            operator: "notEmpty"
                          }
                        },
                        actions: [{ type: "show" }]
                      }
                    ]
                  }
                })
              ]
            }
          ]
        };

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "source_key_unresolved",
          severity: "warning"
        }));
      });

      it("flags a leaf source under a scope root that does not exist", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: {
                    kind: "condition",
                    condition: {
                      kind: "leaf",
                      sourceKey: "$applcant.departmentId",
                      operator: "eq",
                      value: "dept-1"
                    }
                  },
                  actions: [{ type: "show" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toEqual([
          expect.objectContaining({
            code: "source_scope_unknown",
            severity: "warning"
          })
        ]);
      });

      it("flags a $form leaf source whose key is not in scope", () => {
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: {
                    kind: "condition",
                    condition: {
                      kind: "leaf",
                      sourceKey: "$form.missing",
                      operator: "notEmpty"
                    }
                  },
                  actions: [{ type: "show" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toContainEqual(expect.objectContaining({
          code: "source_key_unresolved",
          severity: "warning"
        }));
      });

      it("accepts a $form leaf source whose key is in scope", () => {
        const schema = makeSchema([
          makeField("amount"),
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: {
                    kind: "condition",
                    condition: {
                      kind: "leaf",
                      sourceKey: "$form.amount",
                      operator: "notEmpty"
                    }
                  },
                  actions: [{ type: "show" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });

      it("never flags a $-rooted context source path as unresolved", () => {
        // The path resolves against the host's evaluation context, which the
        // static pass cannot see into — same policy as `$user` members inside
        // an expression source.
        const schema = makeSchema([
          makeField("a", {
            linkage: {
              rules: [
                {
                  id: "Rule_1",
                  trigger: {
                    kind: "condition",
                    condition: {
                      kind: "leaf",
                      sourceKey: "$user.departmentId",
                      operator: "eq",
                      value: "dept-1"
                    }
                  },
                  actions: [{ type: "show" }]
                }
              ]
            }
          })
        ]);

        expect(validateLinkageSchema(schema).issues).toEqual([]);
      });
    });
  });

  describe("form-scope linkage", () => {
    // The form-scope linkage rides as the second argument; the layer carries
    // the root fields it resolves against.
    const layer = makeSchema([makeField("amount")]);

    function validateForm(linkage: FieldLinkage): ReturnType<typeof validateLinkageSchema> {
      return validateLinkageSchema(layer, linkage);
    }

    it("accepts a lifecycle rule carrying an effect action", () => {
      const result = validateForm({
        rules: [
          {
            id: "F1",
            trigger: { kind: "afterSubmit" },
            actions: [{ type: "alert", message: { kind: "literal", value: "done" } }]
          }
        ]
      });

      expect(result.issues).toEqual([]);
    });

    it("accepts a form-wide condition rule resolved against root fields", () => {
      const result = validateForm({
        rules: [
          {
            id: "F1",
            trigger: {
              kind: "condition",
              condition: {
                kind: "leaf",
                sourceKey: "amount",
                operator: "gt",
                value: 0
              }
            },
            actions: [{ type: "navigate", to: { kind: "literal", value: "/ok" } }]
          }
        ]
      });

      expect(result.issues).toEqual([]);
    });

    it("warns when a rule does not fit the control it refers to", () => {
      const amount: Block = {
        id: "Field_amount",
        type: "number",
        key: "amount",
        label: "金额"
      };
      const files: Block = {
        id: "Field_files",
        type: "upload",
        key: "files",
        label: "合同",
        linkage: {
          rules: [
            {
              id: "Rule_assign",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "leaf",
                  sourceKey: "$form.amount",
                  operator: "contains",
                  value: "1"
                }
              },
              actions: [{ type: "assign", value: { kind: "literal", value: "x" } }]
            }
          ]
        }
      };
      const { issues } = validateLinkageSchema({ children: [amount, files] }, {
        rules: [
          {
            id: "Rule_form",
            trigger: {
              kind: "condition",
              condition: {
                kind: "leaf",
                sourceKey: "amount",
                operator: "eq",
                value: "很多"
              }
            },
            actions: [
              {
                type: "set_fields",
                assignments: [{ targetKey: "amount", value: { kind: "literal", value: "abc" } }]
              }
            ]
          }
        ]
      });

      expect(issues.map(issue => [issue.severity, issue.code, issue.message])).toEqual([
        ["warning", "operator_unsupported", "「包含」不适用于字段「金额」，该条件不会按预期生效"],
        ["warning", "assign_ignored", "字段「合同」不支持赋值，该动作不会生效"],
        ["warning", "condition_value_unreachable", "字段「金额」不会取到「很多」，该条件不会按预期生效"],
        ["warning", "literal_unfit", "字段「金额」填不了「abc」，写入后会变成空值"]
      ]);
    });

    it("leaves conditions on a path or a context slot alone", () => {
      const field = makeField("target", {
        linkage: {
          rules: [
            {
              id: "Rule_1",
              trigger: {
                kind: "condition",
                condition: {
                  kind: "group",
                  logic: "all",
                  children: [
                    {
                      kind: "leaf",
                      sourceKey: "$form.amount.unit",
                      operator: "contains",
                      value: "元"
                    },
                    {
                      kind: "leaf",
                      sourceKey: "$user.name",
                      operator: "contains",
                      value: "张"
                    }
                  ]
                }
              },
              actions: [{ type: "show" }]
            }
          ]
        }
      });

      expect(validateLinkageSchema({
        children: [
          {
            id: "Field_amount",
            type: "number",
            key: "amount"
          },
          field
        ]
      }).issues).toEqual([]);
    });

    it("rejects a field-event trigger at form scope", () => {
      const result = validateForm({
        rules: [
          {
            id: "F1",
            trigger: { kind: "change" },
            actions: [{ type: "submit" }]
          }
        ]
      });

      expect(result.issues).toContainEqual(expect.objectContaining({
        code: "trigger_kind_invalid",
        path: "schema.linkage.rules[0].trigger.kind"
      }));
    });

    it("rejects a state action on a form-scope condition rule", () => {
      const result = validateForm({
        rules: [
          {
            id: "F1",
            trigger: {
              kind: "condition",
              condition: {
                kind: "leaf",
                sourceKey: "amount",
                operator: "gt",
                value: 0
              }
            },
            actions: [{ type: "hide" }]
          }
        ]
      });

      expect(result.issues).toContainEqual(expect.objectContaining({
        code: "state_action_on_form_scope",
        severity: "error"
      }));
    });

    it("rejects defaults at form scope (the form has no self field)", () => {
      const result = validateForm({ defaults: { hidden: true } });

      expect(result.issues).toContainEqual(expect.objectContaining({
        code: "defaults_on_form_scope",
        path: "schema.linkage.defaults",
        severity: "error"
      }));
    });
  });
});
