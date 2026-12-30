import type { ApprovalNodeData, FlowDefinition, FormFieldDefinition, NodeDefinition } from "../types";

import { describe, expect, it } from "vitest";

import { validateFlowDefinition } from "./flow-validation";

/**
 * Build a minimal valid start → approval → end definition; callers override
 * the approval node to provoke specific violations.
 */
function flowWith(approvalNode: Partial<Extract<NodeDefinition, { kind: "approval" }>>): FlowDefinition {
  return {
    nodes: [
      {
        id: "start_1",
        kind: "start",
        position: { x: 0, y: 0 },
        data: { name: "开始" }
      },
      {
        id: "approval_1",
        kind: "approval",
        position: { x: 200, y: 0 },
        data: { name: "审批" },
        ...approvalNode
      },
      {
        id: "end_1",
        kind: "end",
        position: { x: 400, y: 0 },
        data: { name: "结束" }
      }
    ],
    edges: [
      {
        id: "e1",
        source: "start_1",
        target: "approval_1"
      },
      {
        id: "e2",
        source: "approval_1",
        target: "end_1"
      }
    ]
  };
}

function codesOf(definition: FlowDefinition, formFields: FormFieldDefinition[] = []): string[] {
  return validateFlowDefinition(definition, { formFields }).map(e => e.code);
}

function quorumFlow(groupQuorum: ApprovalNodeData["groupQuorum"]): FlowDefinition {
  return flowWith({ data: { name: "审批", groupQuorum } });
}

describe("validateFlowDefinition node config rules", () => {
  it("rejects an explicit form rollback strategy on a business flow", () => {
    const flow = flowWith({ data: { name: "审核", rollbackDataStrategy: "keep" } });
    expect(validateFlowDefinition(flow, { businessKind: "meeting" }).map(issue => issue.code)).toContain("business_rollback_data_strategy");
  });

  it("checks the start node's field permissions against the form, and refuses them on a business flow", () => {
    const flow = flowWith({});
    flow.nodes[0]!.data = { name: "开始", fieldPermissions: { reason: "hidden", ghost: "visible" } };
    const formFields: FormFieldDefinition[] = [
      {
        key: "reason",
        kind: "input",
        label: "事由"
      }
    ];

    expect(codesOf(flow, formFields)).toEqual(["field_permission_key_unknown"]);
    expect(validateFlowDefinition(flow, { businessKind: "meeting", formFields }).map(issue => issue.code))
      .toEqual(["business_start_field_permissions"]);
  });

  it("accepts a bare designer-default approval node", () => {
    expect(codesOf(flowWith({}))).toEqual([]);
  });

  it("rejects a ratio pass rule without a usable ratio", () => {
    expect(codesOf(flowWith({ data: { name: "审批", passRule: "ratio" } })))
      .toContain("pass_ratio_range");
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        passRule: "ratio",
        passRatio: 120
      }
    })))
      .toContain("pass_ratio_range");
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        passRule: "ratio",
        // Percentage convention: 0.6 means 0.6%, an unusual but legal threshold.
        passRatio: 0.6
      }
    })))
      .toEqual([]);
  });

  it("rejects a fixed-count pass rule without a positive whole count", () => {
    expect(codesOf(flowWith({ data: { name: "审批", passRule: "fixed_count" } })))
      .toContain("pass_count_range");
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        passRule: "fixed_count",
        passCount: 2.5
      }
    })))
      .toContain("pass_count_range");
  });

  it("accepts a fixed count above any panel size", () => {
    // Assignees resolve at run time; the engine caps the count by them.
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        passRule: "fixed_count",
        passCount: 100
      }
    })))
      .toEqual([]);
  });

  it("rejects an unknown reject rule, which a sequential node does not read", () => {
    const data: ApprovalNodeData = { name: "审批", passRule: "any" };

    expect(codesOf(flowWith({ data: { ...data, rejectRule: "any" } }))).toEqual([]);
    expect(codesOf(flowWith({ data: { ...data, rejectRule: "majority" as never } }))).toContain("invalid_reject_rule");
    expect(codesOf(flowWith({
      data: {
        ...data,
        approvalMethod: "sequential",
        rejectRule: "majority" as never
      }
    }))).toEqual([]);
  });

  it("checks a group quorum against the registered groupings and its thresholds", () => {
    expect(codesOf(quorumFlow({
      groupBy: "department",
      groupRule: "fixed_count",
      groupCount: 2
    }))).toEqual([]);
    expect(codesOf(quorumFlow({ groupBy: "assignee_rule", groupRule: "all" }))).toEqual([]);
    expect(codesOf(quorumFlow({ groupBy: "department", groupRule: "fixed_count" }))).toEqual(["group_count_range"]);
    expect(codesOf(quorumFlow({
      groupBy: "department",
      groupRule: "all",
      minPerGroup: 0
    }))).toEqual(["min_per_group_range"]);
    expect(codesOf(quorumFlow({ groupBy: "department", groupRule: "some" as never }))).toEqual(["invalid_group_rule"]);

    const specialty = quorumFlow({ groupBy: "specialty", groupRule: "all" });
    expect(codesOf(specialty)).toEqual(["invalid_grouping"]);
    expect(validateFlowDefinition(specialty, {
      groupings: [
        {
          kind: "specialty",
          label: "专业方向",
          selection: "none"
        }
      ]
    })).toEqual([]);
  });

  it("does not judge what a sequential node keeps from having been parallel", () => {
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        approvalMethod: "sequential",
        addAssigneeTypes: ["before"],
        passRule: "ratio",
        groupQuorum: { groupBy: "retired", groupRule: "fixed_count" }
      }
    }))).toEqual([]);
  });

  it("rejects out-of-vocabulary enum values", () => {
    expect(codesOf(flowWith({ data: { name: "审批", executionType: "auto" as never } })))
      .toContain("invalid_execution_type");
    expect(codesOf(flowWith({ data: { name: "审批", passRule: "any_reject" as never } })))
      .toContain("invalid_pass_rule");
    expect(codesOf(flowWith({ data: { name: "审批", rollbackType: "first" as never } })))
      .toContain("invalid_rollback_type");
    expect(codesOf(flowWith({ data: { name: "审批", emptyAssigneeAction: "skip" as never } })))
      .toContain("invalid_empty_assignee_action");
  });

  it("rejects out-of-vocabulary addAssigneeTypes entries", () => {
    // The backend rejects these at JSON decode time (strict UnmarshalJSON on
    // AddAssigneeType), so the editor validator must catch them pre-deploy.
    expect(codesOf(flowWith({ data: { name: "审批", addAssigneeTypes: ["before", "sideways" as never] } })))
      .toContain("invalid_add_assignee_type");
    expect(codesOf(flowWith({ data: { name: "审批", addAssigneeTypes: ["before", "after", "parallel"] } })))
      .toEqual([]);
  });

  it("rejects auto_reject on handle nodes", () => {
    const definition = flowWith({});
    const handleNode = definition.nodes[1]!;
    Object.assign(handleNode, {
      kind: "handle",
      data: {
        name: "办理",
        executionType: "auto_reject",
        timeoutAction: "auto_reject",
        emptyAssigneeAction: "auto_reject"
      }
    });

    const codes = validateFlowDefinition(definition).map(e => e.code);

    expect(codes).toContain("handle_execution_auto_reject");
    expect(codes).toContain("handle_timeout_auto_reject");
    expect(codes).toContain("handle_empty_assignee_auto_reject");
  });

  it("accepts rejecting when an approval node resolves nobody", () => {
    expect(codesOf(flowWith({ data: { name: "审批", emptyAssigneeAction: "auto_reject" } })))
      .toEqual([]);
  });

  it("rejects duplicate non-default branch priorities", () => {
    const definition: FlowDefinition = {
      nodes: [
        {
          id: "start_1",
          kind: "start",
          position: { x: 0, y: 0 },
          data: { name: "开始" }
        },
        {
          id: "cond_1",
          kind: "condition",
          position: { x: 200, y: 0 },
          data: {
            name: "条件",
            branches: [
              {
                id: "b1",
                label: "条件1",
                priority: 1,
                conditionGroups: [
                  {
                    conditions: [
                      {
                        kind: "expression",
                        subject: "",
                        operator: "",
                        value: undefined,
                        expression: "true"
                      }
                    ]
                  }
                ]
              },
              {
                id: "b2",
                label: "条件2",
                priority: 1,
                conditionGroups: [
                  {
                    conditions: [
                      {
                        kind: "expression",
                        subject: "",
                        operator: "",
                        value: undefined,
                        expression: "true"
                      }
                    ]
                  }
                ]
              },
              {
                id: "b_default",
                label: "默认",
                priority: 99,
                isDefault: true
              }
            ]
          }
        },
        {
          id: "end_1",
          kind: "end",
          position: { x: 400, y: 0 },
          data: { name: "结束" }
        }
      ],
      edges: [
        {
          id: "e1",
          source: "start_1",
          target: "cond_1"
        },
        {
          id: "e2",
          source: "cond_1",
          target: "end_1",
          sourceHandle: "b1"
        },
        {
          id: "e3",
          source: "cond_1",
          target: "end_1",
          sourceHandle: "b2"
        },
        {
          id: "e4",
          source: "cond_1",
          target: "end_1",
          sourceHandle: "b_default"
        }
      ]
    };

    expect(codesOf(definition)).toContain("duplicate_branch_priority");
  });

  it("rejects dangling and self rollback targets", () => {
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        rollbackType: "specified",
        rollbackTargetKeys: ["ghost"]
      }
    }))).toContain("rollback_target_unknown");

    expect(codesOf(flowWith({
      data: {
        name: "审批",
        rollbackType: "specified",
        rollbackTargetKeys: ["approval_1"]
      }
    }))).toContain("rollback_target_self");
  });

  it("requires node admins for a live timeout escalation", () => {
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        timeoutHours: 24,
        timeoutAction: "transfer_admin"
      }
    }))).toContain("timeout_admin_users_required");
  });

  it("accepts a timeout escalation with node admins", () => {
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        timeoutHours: 24,
        timeoutAction: "transfer_admin",
        adminUserIds: ["admin-1"]
      }
    }))).toEqual([]);
  });

  it("ignores a timeout action on a node without a deadline", () => {
    expect(codesOf(flowWith({ data: { name: "审批", timeoutAction: "transfer_admin" } }))).toEqual([]);
  });

  it("requires fallback users for transfer_specified", () => {
    expect(codesOf(flowWith({ data: { name: "审批", emptyAssigneeAction: "transfer_specified" } })))
      .toContain("fallback_users_required");
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        emptyAssigneeAction: "transfer_specified",
        fallbackUserIds: ["u1"]
      }
    }))).toEqual([]);
  });

  it("requires admin users for transfer_admin", () => {
    expect(codesOf(flowWith({ data: { name: "审批", emptyAssigneeAction: "transfer_admin" } })))
      .toContain("admin_users_required");
  });

  it("requires rollback targets for specified rollback", () => {
    expect(codesOf(flowWith({ data: { name: "审批", rollbackType: "specified" } })))
      .toContain("rollback_targets_required");
  });

  it("requires a form field for form_field assignees and ccs", () => {
    expect(codesOf(flowWith({
      data: { name: "审批", assignees: [{ kind: "form_field", sortOrder: 1 }] }
    }))).toContain("assignee_form_field_required");

    expect(codesOf(flowWith({
      data: { name: "审批", ccs: [{ kind: "form_field" }] }
    }))).toContain("cc_form_field_required");
  });

  it("rejects assignee and cc kinds the application does not register", () => {
    expect(codesOf(flowWith({
      data: { name: "审批", assignees: [{ kind: "robot", sortOrder: 1 }] }
    }))).toContain("invalid_assignee_kind");

    expect(codesOf(flowWith({
      data: { name: "审批", ccs: [{ kind: "robot" }] }
    }))).toContain("invalid_cc_kind");
  });

  it("requires selected ids for kinds that pick from a catalog", () => {
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        assignees: [
          {
            kind: "user",
            ids: [],
            sortOrder: 1
          }
        ]
      }
    }))).toContain("assignee_ids_required");

    // Blank entries select nobody just as an empty list does.
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        assignees: [
          {
            kind: "role",
            ids: ["  "],
            sortOrder: 1
          }
        ]
      }
    }))).toContain("assignee_ids_required");

    expect(codesOf(flowWith({
      data: { name: "审批", ccs: [{ kind: "department", ids: [] }] }
    }))).toContain("cc_ids_required");
  });

  it("accepts kinds resolved from the applicant without any selection", () => {
    expect(codesOf(flowWith({
      data: {
        name: "审批",
        assignees: [
          { kind: "self", sortOrder: 1 },
          { kind: "superior", sortOrder: 2 },
          { kind: "department_leader", sortOrder: 3 }
        ]
      }
    }))).toEqual([]);
  });

  // The vocabularies are open registries on the backend: a host kind becomes
  // valid by being served in the catalog, with no change here.
  it("validates host kinds from the supplied catalog", () => {
    const definition = flowWith({
      data: {
        name: "审批",
        assignees: [{ kind: "head_nurse", sortOrder: 1 }],
        ccs: [{ kind: "expert_panel", ids: ["panel-1"] }]
      }
    });

    expect(validateFlowDefinition(definition, {
      formFields: [],
      assigneeKinds: [
        {
          kind: "head_nurse",
          label: "护士长",
          selection: "none"
        }
      ],
      ccKinds: [
        {
          kind: "expert_panel",
          label: "专家组",
          selection: "custom"
        }
      ]
    }).map(e => e.code)).toEqual([]);

    // The same definition against the built-in catalog: both kinds unknown.
    expect(codesOf(definition)).toEqual(
      expect.arrayContaining(["invalid_assignee_kind", "invalid_cc_kind"])
    );
  });

  it("holds a host catalog kind to the input its selection declares", () => {
    const definition = flowWith({
      data: {
        name: "审批",
        assignees: [
          {
            kind: "expert_panel",
            ids: [],
            sortOrder: 1
          }
        ]
      }
    });

    expect(validateFlowDefinition(definition, {
      formFields: [],
      assigneeKinds: [
        {
          kind: "expert_panel",
          label: "专家组",
          selection: "custom"
        }
      ]
    }).map(e => e.code)).toContain("assignee_ids_required");
  });

  it("validates branch conditions on condition nodes", () => {
    const definition: FlowDefinition = {
      nodes: [
        {
          id: "start_1",
          kind: "start",
          position: { x: 0, y: 0 },
          data: { name: "开始" }
        },
        {
          id: "cond_1",
          kind: "condition",
          position: { x: 200, y: 0 },
          data: {
            name: "条件",
            branches: [
              {
                id: "b1",
                label: "空字段",
                priority: 1,
                conditionGroups: [
                  {
                    conditions: [
                      {
                        kind: "field",
                        subject: "",
                        operator: "eq",
                        value: 1,
                        expression: ""
                      }
                    ]
                  }
                ]
              },
              {
                id: "b2",
                label: "空表达式",
                priority: 2,
                conditionGroups: [
                  {
                    conditions: [
                      {
                        kind: "expression",
                        subject: "",
                        operator: "eq",
                        value: undefined,
                        expression: "  "
                      }
                    ]
                  }
                ]
              },
              {
                id: "b_default",
                label: "默认",
                priority: 99,
                isDefault: true
              }
            ]
          }
        },
        {
          id: "end_1",
          kind: "end",
          position: { x: 400, y: 0 },
          data: { name: "结束" }
        }
      ],
      edges: [
        {
          id: "e1",
          source: "start_1",
          target: "cond_1"
        },
        {
          id: "e2",
          source: "cond_1",
          target: "end_1",
          sourceHandle: "b1"
        },
        {
          id: "e3",
          source: "cond_1",
          target: "end_1",
          sourceHandle: "b2"
        },
        {
          id: "e4",
          source: "cond_1",
          target: "end_1",
          sourceHandle: "b_default"
        }
      ]
    };

    const codes = codesOf(definition);

    expect(codes).toContain("condition_subject_required");
    expect(codes).toContain("condition_expression_required");
  });
});

/**
 * Build a start → condition(+branches) → approval → end definition for
 * branch-condition rules; the condition node routes b1 to the approval node
 * and the default branch shares that edge target via a second handle edge.
 */
function conditionFlowWith(branches: unknown): FlowDefinition {
  return {
    nodes: [
      {
        id: "start_1",
        kind: "start",
        position: { x: 0, y: 0 },
        data: { name: "开始" }
      },
      {
        id: "cond_1",
        kind: "condition",
        position: { x: 200, y: 0 },
        data: { name: "条件", branches } as never
      },
      {
        id: "approval_1",
        kind: "approval",
        position: { x: 400, y: 0 },
        data: { name: "审批" }
      },
      {
        id: "end_1",
        kind: "end",
        position: { x: 600, y: 0 },
        data: { name: "结束" }
      }
    ],
    edges: [
      {
        id: "e1",
        source: "start_1",
        target: "cond_1"
      },
      {
        id: "e2",
        source: "cond_1",
        target: "approval_1",
        sourceHandle: "b1"
      },
      {
        id: "e3",
        source: "cond_1",
        target: "approval_1",
        sourceHandle: "b_default"
      },
      {
        id: "e4",
        source: "approval_1",
        target: "end_1"
      }
    ]
  };
}

const defaultBranch = {
  id: "b_default",
  label: "默认",
  priority: 99,
  isDefault: true
};

function aggregateBranch(condition: Record<string, unknown>) {
  return [
    {
      id: "b1",
      label: "条件1",
      priority: 1,
      conditionGroups: [
        {
          conditions: [
            {
              kind: "field",
              subject: "items",
              operator: "gt",
              value: 1,
              expression: "",
              ...condition
            }
          ]
        }
      ]
    },
    defaultBranch
  ];
}

describe("validateFlowDefinition branch condition structure", () => {
  it("accepts a scalar subject supplied by host globals at runtime", () => {
    const definition = conditionFlowWith(aggregateBranch({ subject: "regionalBudget" }));
    expect(codesOf(definition, [])).toEqual([]);
  });

  it("rejects a non-default branch without condition groups", () => {
    const codes = codesOf(conditionFlowWith([
      {
        id: "b1",
        label: "条件1",
        priority: 1
      },
      defaultBranch
    ]));

    expect(codes).toContain("branch_conditions_required");
  });

  it("rejects an empty condition group", () => {
    const codes = codesOf(conditionFlowWith([
      {
        id: "b1",
        label: "条件1",
        priority: 1,
        conditionGroups: [{ conditions: [] }]
      },
      defaultBranch
    ]));

    expect(codes).toContain("condition_group_empty");
  });
});

describe("validateFlowDefinition aggregate conditions", () => {
  it("uses a form table for aggregates even when a scalar global has the same key", () => {
    const definition = conditionFlowWith(aggregateBranch({ aggregate: "sum", column: "qty" }));
    expect(validateFlowDefinition(definition, {
      formFields: [
        {
          key: "items",
          label: "明细",
          kind: "table",
          columns: [
            {
              key: "qty",
              label: "数量",
              kind: "number"
            }
          ]
        }
      ],
      globalSubjects: [
        {
          key: "items",
          label: "业务参数",
          kind: "input"
        }
      ]
    })).toEqual([]);
  });

  it("rejects an aggregate over a global table absent from the form inventory", () => {
    const definition = conditionFlowWith(aggregateBranch({ aggregate: "count" }));
    expect(validateFlowDefinition(definition, {
      formFields: [],
      globalSubjects: [
        {
          key: "items",
          label: "全局明细",
          kind: "table"
        }
      ]
    }).map(issue => issue.code)).toContain("unknown_catalog_field");
  });

  it("rejects a form table column that is not numeric", () => {
    const definition = conditionFlowWith(aggregateBranch({ aggregate: "sum", column: "name" }));
    expect(codesOf(definition, [
      {
        key: "items",
        label: "明细",
        kind: "table",
        columns: [
          {
            key: "name",
            label: "名称",
            kind: "input"
          }
        ]
      }
    ]))
      .toContain("invalid_aggregate_reference");
  });

  it("checks the chosen business catalog for condition and personnel references", () => {
    const fields: FormFieldDefinition[] = [
      {
        key: "lead",
        kind: "input",
        label: "负责人"
      }
    ];
    const definition = flowWith({
      data: {
        name: "审核",
        assignees: [
          {
            kind: "form_field",
            formField: "lead",
            sortOrder: 1
          }
        ]
      }
    });
    expect(codesOf(definition, fields)).toEqual([]);
    expect(codesOf(definition, [])).toContain("unknown_catalog_field");
    const missingField = conditionFlowWith(aggregateBranch({ aggregate: "sum", column: "qty" }));
    expect(codesOf(missingField, fields)).toContain("unknown_catalog_field");
    const scalarAggregate = conditionFlowWith(aggregateBranch({ aggregate: "count", subject: "lead" }));
    expect(codesOf(scalarAggregate, fields)).toContain("invalid_aggregate_reference");
  });

  it("accepts a well-formed sum aggregate", () => {
    const codes = codesOf(conditionFlowWith(aggregateBranch({ aggregate: "sum", column: "qty" })), [
      {
        key: "items",
        label: "明细",
        kind: "table",
        columns: [
          {
            key: "qty",
            label: "数量",
            kind: "number"
          }
        ]
      }
    ]);

    expect(codes).toEqual([]);
  });

  it("rejects aggregating on a fixed-row table's header itemKey (not a template column)", () => {
    const codes = codesOf(conditionFlowWith(aggregateBranch({ aggregate: "sum", column: "item" })), [
      {
        key: "items",
        label: "自查表",
        kind: "table",
        columns: [
          {
            key: "score",
            label: "扣分",
            kind: "number"
          }
        ]
      }
    ]);

    expect(codes).toContain("invalid_aggregate_reference");
  });

  it("accepts count without a column", () => {
    const codes = codesOf(conditionFlowWith(aggregateBranch({ aggregate: "count" })), [
      {
        key: "items",
        label: "明细",
        kind: "table",
        columns: [
          {
            key: "qty",
            label: "数量",
            kind: "number"
          }
        ]
      }
    ]);

    expect(codes).toEqual([]);
  });

  it("rejects an unknown aggregate kind", () => {
    const codes = codesOf(conditionFlowWith(aggregateBranch({ aggregate: "median", column: "qty" })));

    expect(codes).toContain("invalid_aggregate");
  });

  it("rejects non-numeric operators over a fold", () => {
    const codes = codesOf(conditionFlowWith(aggregateBranch({
      aggregate: "sum",
      column: "qty",
      operator: "contains"
    })));

    expect(codes).toContain("aggregate_operator");
  });

  it("rejects count with a column", () => {
    const codes = codesOf(conditionFlowWith(aggregateBranch({ aggregate: "count", column: "qty" })));

    expect(codes).toContain("aggregate_column_forbidden");
  });

  it("rejects sum without a column", () => {
    const codes = codesOf(conditionFlowWith(aggregateBranch({ aggregate: "sum" })));

    expect(codes).toContain("aggregate_column_required");
  });

  it("rejects an aggregate on an expression condition", () => {
    const codes = codesOf(conditionFlowWith(aggregateBranch({
      kind: "expression",
      expression: "true",
      aggregate: "sum",
      column: "qty"
    })));

    expect(codes).toContain("aggregate_on_expression");
  });
});

function scalarFieldFlow(subject: string, operator: string, value: unknown = "go") {
  return conditionFlowWith([
    {
      id: "b1",
      label: "分支 1",
      priority: 1,
      conditionGroups: [
        {
          conditions: [
            {
              kind: "field" as const,
              subject,
              operator: operator as never,
              value,
              expression: ""
            }
          ]
        }
      ]
    },
    {
      id: "b_default",
      label: "默认",
      isDefault: true,
      priority: 99
    }
  ]);
}

function codesForScalar(subject: string, operator: string, formFields: FormFieldDefinition[]) {
  return codesOf(scalarFieldFlow(subject, operator), formFields);
}

describe("validateFlowDefinition field condition operator compatibility", () => {
  const fields: FormFieldDefinition[] = [
    {
      key: "skills",
      kind: "select",
      label: "技能",
      isMultiple: true
    },
    {
      key: "category",
      kind: "select",
      label: "类别"
    },
    {
      key: "attachment",
      kind: "upload",
      label: "附件"
    },
    {
      key: "meetingAt",
      kind: "datetime",
      label: "会议时间"
    },
    {
      key: "leaveSpan",
      kind: "daterange",
      label: "请假区间",
      granularity: "month"
    },
    {
      key: "applicantId",
      kind: "select",
      label: "同名字段",
      isMultiple: true
    },
    {
      key: "urgent",
      kind: "boolean",
      label: "是否加急"
    }
  ];

  it("accepts eq and ne against true or false on a boolean field", () => {
    expect(codesOf(scalarFieldFlow("urgent", "eq", false), fields)).toEqual([]);
    expect(codesOf(scalarFieldFlow("urgent", "ne", true), fields)).toEqual([]);
  });

  it("rejects a non-boolean value or an emptiness operator on a boolean field", () => {
    expect(codesOf(scalarFieldFlow("urgent", "eq", "true"), fields)).toContain("condition_value_not_boolean");
    expect(codesOf(scalarFieldFlow("urgent", "eq", undefined), fields)).toContain("condition_value_not_boolean");
    expect(codesOf(scalarFieldFlow("urgent", "is_empty"), fields)).toContain("condition_operator_not_allowed");
  });

  it("rejects eq and in on a multi-value select field", () => {
    expect(codesForScalar("skills", "eq", fields))
      .toContain("condition_operator_not_allowed");
    expect(codesForScalar("skills", "in", fields))
      .toContain("condition_operator_not_allowed");
  });

  it("accepts contains, not_contains, is_empty, and is_not_empty on a multi-value select field", () => {
    expect(codesForScalar("skills", "contains", fields)).toEqual([]);
    expect(codesForScalar("skills", "not_contains", fields)).toEqual([]);
    expect(codesForScalar("skills", "is_empty", fields)).toEqual([]);
    expect(codesForScalar("skills", "is_not_empty", fields)).toEqual([]);
  });

  it("reports a condition on a field neither the form nor the globals have, once both are known", () => {
    const flow = scalarFieldFlow("deletedField", "eq", "1");
    const codesWith = (globalSubjects?: FormFieldDefinition[]) => validateFlowDefinition(flow, { formFields: fields, globalSubjects }).map(issue => issue.code);

    expect(codesWith([])).toEqual(["condition_subject_unknown"]);
    expect(codesWith([
      {
        key: "deletedField",
        kind: "input",
        label: "流程变量"
      }
    ])).toEqual([]);
    expect(codesWith(undefined)).toEqual([]);
  });

  it("rejects contains on a single-value select field", () => {
    expect(codesForScalar("category", "contains", fields))
      .toContain("condition_operator_not_allowed");
  });

  it("rejects eq on an upload field", () => {
    expect(codesForScalar("attachment", "eq", fields))
      .toContain("condition_operator_not_allowed");
  });

  it("accepts ordering operators and rejects contains on a datetime field", () => {
    expect(codesForScalar("meetingAt", "gte", fields)).toEqual([]);
    expect(codesForScalar("meetingAt", "eq", fields)).toEqual([]);
    expect(codesForScalar("meetingAt", "contains", fields))
      .toContain("condition_operator_not_allowed");
  });

  it("accepts only emptiness operators on a daterange field", () => {
    expect(codesForScalar("leaveSpan", "is_empty", fields)).toEqual([]);
    expect(codesForScalar("leaveSpan", "is_not_empty", fields)).toEqual([]);
    expect(codesForScalar("leaveSpan", "eq", fields))
      .toContain("condition_operator_not_allowed");
    expect(codesForScalar("leaveSpan", "gt", fields))
      .toContain("condition_operator_not_allowed");
  });

  it("skips built-in applicant subjects even when a form field shares the key", () => {
    expect(codesForScalar("applicantId", "eq", fields)).toEqual([]);
  });

  it("skips host global subjects absent from formFields or shadowing a form field", () => {
    expect(codesForScalar("tenantTier", "eq", fields)).toEqual([]);

    const errors = validateFlowDefinition(scalarFieldFlow("skills", "eq"), {
      formFields: fields,
      globalSubjects: [
        {
          key: "skills",
          kind: "input",
          label: "全局变量"
        }
      ]
    });

    expect(errors).toEqual([]);
  });
});

describe("validateFlowDefinition sequential add-assignee", () => {
  it("rejects the parallel add-assignee type on sequential nodes", () => {
    const codes = codesOf(flowWith({
      data: {
        name: "审批",
        approvalMethod: "sequential",
        addAssigneeTypes: ["before", "parallel"]
      } as never
    }));

    expect(codes).toContain("sequential_parallel_add_assignee");
  });

  it("accepts before/after on sequential nodes", () => {
    const codes = codesOf(flowWith({
      data: {
        name: "审批",
        approvalMethod: "sequential",
        addAssigneeTypes: ["before", "after"]
      } as never
    }));

    expect(codes).toEqual([]);
  });
});

const FORM_FIELDS: FormFieldDefinition[] = [
  {
    key: "reason",
    kind: "input",
    label: "原因"
  },
  {
    key: "amount",
    kind: "number",
    label: "金额"
  }
];

/**
 * Build a start → cc → end definition, swapping the default approval node for
 * a cc node the same way {@link flowWith} builds approval-node cases — mirrors
 * the existing handle-node swap (see "rejects auto_reject on handle nodes").
 */
function ccFlowWith(fieldPermissions: Record<string, string>): FlowDefinition {
  const definition = flowWith({});
  const ccNode = definition.nodes[1]!;

  Object.assign(ccNode, {
    kind: "cc",
    data: { name: "抄送", fieldPermissions }
  });

  return definition;
}

describe("validateFlowDefinition field permissions", () => {
  it("accepts the full vocabulary on an approval node", () => {
    const codes = codesOf(flowWith({
      data: {
        name: "审批",
        fieldPermissions: {
          reason: "visible",
          amount: "editable"
        }
      }
    }), FORM_FIELDS);

    expect(codes).toEqual([]);
  });

  it("accepts visible/hidden on a cc node", () => {
    const codes = codesOf(ccFlowWith({ reason: "visible", amount: "hidden" }), FORM_FIELDS);

    expect(codes).toEqual([]);
  });

  it("rejects an out-of-enum permission value", () => {
    const codes = codesOf(flowWith({
      data: { name: "审批", fieldPermissions: { reason: "locked" as never } }
    }), FORM_FIELDS);

    expect(codes).toContain("invalid_field_permission");
  });

  it("rejects an unknown field key", () => {
    const codes = codesOf(flowWith({
      data: { name: "审批", fieldPermissions: { ghost: "visible" } }
    }), FORM_FIELDS);

    expect(codes).toContain("field_permission_key_unknown");
  });

  it("rejects editable on a cc node", () => {
    const codes = codesOf(ccFlowWith({ reason: "editable" }), FORM_FIELDS);

    expect(codes).toContain("cc_field_permission_not_allowed");
  });

  it("rejects required on a cc node", () => {
    const codes = codesOf(ccFlowWith({ reason: "required" }), FORM_FIELDS);

    expect(codes).toContain("cc_field_permission_not_allowed");
  });

  it("accepts a node without field permissions", () => {
    expect(codesOf(flowWith({}), FORM_FIELDS)).toEqual([]);
  });

  it("rejects field permissions when the form has zero fields", () => {
    const codes = codesOf(flowWith({
      data: { name: "审批", fieldPermissions: { reason: "visible" } }
    }));

    expect(codes).toContain("field_permission_key_unknown");
  });

  it("does not gate required on a conditionally-hidden field", () => {
    // The required-on-conditionally-hidden deadlock hint is a NON-blocking
    // FieldPermissionTable tooltip, never a validation issue — the consumers
    // (handlePublish, the wizard step) gate on `errors.length === 0`, so a
    // warning here would wrongly block publish. hasConditionalVisibility rides
    // the field inventory but validateFlowDefinition only reads the key, so the
    // gate stays clean.
    const conditionallyHidden: FormFieldDefinition[] = [
      {
        key: "reason",
        kind: "input",
        label: "原因",
        hasConditionalVisibility: true
      }
    ];
    const codes = codesOf(flowWith({
      data: { name: "审批", fieldPermissions: { reason: "required" } }
    }), conditionallyHidden);

    expect(codes).toEqual([]);
  });
});

describe("validateFlowDefinition formFields tri-state", () => {
  it("skips only the key-existence check when the inventory is unavailable (undefined)", () => {
    // No second argument at all — distinct from codesOf's own `= []` default,
    // which simulates the "form has zero fields" state instead.
    const codes = validateFlowDefinition(flowWith({
      data: { name: "审批", fieldPermissions: { ghost: "locked" as never } }
    })).map(e => e.code);

    expect(codes).not.toContain("field_permission_key_unknown");
    // The enum-validity check needs no inventory and still runs.
    expect(codes).toContain("invalid_field_permission");
  });

  it("still runs the CC visible/hidden-subset check when the inventory is unavailable", () => {
    const codes = validateFlowDefinition(ccFlowWith({ ghost: "editable" })).map(e => e.code);

    expect(codes).not.toContain("field_permission_key_unknown");
    expect(codes).toContain("cc_field_permission_not_allowed");
  });

  it("flags every key as dangling when the inventory is an explicit empty array", () => {
    const codes = codesOf(flowWith({
      data: { name: "审批", fieldPermissions: { reason: "visible" } }
    }), []);

    expect(codes).toContain("field_permission_key_unknown");
  });
});

describe("validateFlowDefinition required field permission vs. auto_pass timeout", () => {
  it("rejects required + auto_pass on an approval node", () => {
    const codes = codesOf(flowWith({
      data: {
        name: "审批",
        timeoutAction: "auto_pass",
        fieldPermissions: { reason: "required" }
      }
    }), FORM_FIELDS);

    expect(codes).toContain("field_permission_required_auto_pass");
  });

  it("rejects required + auto_pass on a handle node", () => {
    const definition = flowWith({});
    const handleNode = definition.nodes[1]!;

    Object.assign(handleNode, {
      kind: "handle",
      data: {
        name: "办理",
        timeoutAction: "auto_pass",
        fieldPermissions: { reason: "required" }
      }
    });

    const codes = codesOf(definition, FORM_FIELDS);

    expect(codes).toContain("field_permission_required_auto_pass");
  });

  it("accepts required + auto_reject", () => {
    const codes = codesOf(flowWith({
      data: {
        name: "审批",
        timeoutAction: "auto_reject",
        fieldPermissions: { reason: "required" }
      }
    }), FORM_FIELDS);

    expect(codes).not.toContain("field_permission_required_auto_pass");
  });

  it("accepts visible-only + auto_pass", () => {
    const codes = codesOf(flowWith({
      data: {
        name: "审批",
        timeoutAction: "auto_pass",
        fieldPermissions: { reason: "visible" }
      }
    }), FORM_FIELDS);

    expect(codes).not.toContain("field_permission_required_auto_pass");
  });

  it("accepts required with an omitted timeout action, mirroring its normalized default (none)", () => {
    // TASK_NODE_DEFAULTS.timeoutAction resolves an omitted field to "none",
    // never "auto_pass", so a required permission alone never conflicts.
    const codes = codesOf(flowWith({
      data: { name: "审批", fieldPermissions: { reason: "required" } }
    }), FORM_FIELDS);

    expect(codes).not.toContain("field_permission_required_auto_pass");
  });

  it("needs no form inventory: still runs when formFields is undefined", () => {
    const codes = validateFlowDefinition(flowWith({
      data: {
        name: "审批",
        timeoutAction: "auto_pass",
        fieldPermissions: { reason: "required" }
      }
    })).map(e => e.code);

    expect(codes).toContain("field_permission_required_auto_pass");
  });
});
