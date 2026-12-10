import type { FlowDefinition } from "@vef-framework-react/approval-flow-editor";
import type { FormSchema } from "@vef-framework-react/form-editor";

import type { FieldMigration, Flow, FormMigrationPreview, InitiatorParams, StorageMode } from "../../../types";
import type { MigrationRow } from "./form-migration";
import type { FlowDraft, FlowDraftBasic } from "./types";

import { validateFlowDefinition } from "@vef-framework-react/approval-flow-editor";
import { projectFormSchema, validateApprovalSchema } from "@vef-framework-react/approval-form-bridge";
import { windowRuleIssue } from "@vef-framework-react/calendar";
import { Button, Drawer, Flex, globalCssVars, showSuccessMessage, Spin, Steps, Text } from "@vef-framework-react/components";
import { useMutation, useQuery } from "@vef-framework-react/core";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useCategoryApi, useFlowApi } from "../../../api";
import { toEditorPlugins, useApprovalPlugins } from "../../../plugins";
import { VOID_REQUEST_KIND } from "../../../types";
import { buildCategoryTreeOptions } from "../../category-page/form";
import { BasicStep } from "./basic-step";
import { FieldCatalog } from "./field-catalog";
import { FlowStep } from "./flow-step";
import { initialRows, needsMigrationDialog, suggestRenames, toFieldMigrations } from "./form-migration";
import { FormMigrationDialog } from "./form-migration-dialog";
import { FormStep } from "./form-step";
import { ReviewStep } from "./review-step";
import {
  createEmptyDraft,
  EMPTY_FLOW_DEFINITION,
  formTableNameForSubmit,
  formTableNameIssue,
  hasFormTables,
  initiatorsForSubmit,
  isBindingValid,
  missingTitleField,
  suggestFormTableName
} from "./types";
import { useSelectedVoidFlow, voidPolicyIssue } from "./void-policy";

/**
 * A pending migration question: the dialog's starting state, and the answer
 * the submit chain waits on — the rules, or undefined when the user backs
 * out.
 */
interface MigrationRequest {
  rows: MigrationRow[];
  preview: FormMigrationPreview;
  resolve: (rules: FieldMigration[] | undefined) => void;
}

const STEP_ITEMS = [
  { title: "流程设置" },
  { title: "表单设计" },
  { title: "流程设计" },
  { title: "审阅提交" }
];

export interface FlowDesignerDrawerProps {
  open: boolean;
  /**
   * The flow being redesigned; omit to create a new one. The published
   * version's definition seeds the editors.
   */
  flow?: Flow;
  /**
   * The tenant new flows are created under.
   */
  tenantId: string;
  onClose: () => void;
}

/**
 * The designer's inner body, mounted fresh per drawer opening (keyed by the
 * parent) so editor seeds and step state never leak between sessions.
 */
function DesignerBody({
  flow,
  tenantId,
  onClose
}: Omit<FlowDesignerDrawerProps, "open">) {
  const flowApi = useFlowApi();
  const categoryApi = useCategoryApi();
  const plugins = useApprovalPlugins();

  const isEditing = flow !== undefined;

  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<FlowDraft | null>(() => isEditing ? null : createEmptyDraft(tenantId));
  const [versionDescription, setVersionDescription] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [migration, setMigration] = useState<MigrationRequest | null>(null);

  // A flow's tenant never changes, and a flow — a shared one too — sits under
  // a category of its own tenant, so the picker offers exactly those.
  const flowTenantId = flow?.tenantId ?? tenantId;
  // Fixed once the flow exists; while creating, the basic step's switch.
  const isShared = flow?.isShared ?? draft?.basic.isShared ?? false;
  const { data: categories } = useQuery({
    queryFn: categoryApi.findTree,
    queryKey: [categoryApi.findTree.key, { tenantId: flowTenantId }]
  });
  const categoryOptions = useMemo(() => buildCategoryTreeOptions(categories ?? []), [categories]);

  // Editing seeds from the newest deployment, published or not — deploying
  // without publishing must not hide that work from the next editing session.
  // The slim version list resolves the latest version id, then get_graph
  // fetches that version's full definition.
  const { data: versions } = useQuery({
    queryFn: flowApi.findVersions,
    queryKey: [flowApi.findVersions.key, { flowId: flow?.id ?? "" }],
    enabled: isEditing
  });
  const latestVersionId = versions?.[0]?.id;
  const { data: graph } = useQuery({
    queryFn: flowApi.getGraph,
    queryKey: [flowApi.getGraph.key, { flowId: flow?.id ?? "", versionId: latestVersionId ?? "" }],
    enabled: isEditing && latestVersionId !== undefined
  });
  // Table storage migrates data from the published version, whose design
  // tells a renamed field from a replaced one. Usually the latest version, so
  // the two queries share one fetch.
  const publishedVersionId = versions?.find(version => version.status === "published")?.id;
  const { data: publishedGraph } = useQuery({
    queryFn: flowApi.getGraph,
    queryKey: [flowApi.getGraph.key, { flowId: flow?.id ?? "", versionId: publishedVersionId ?? "" }],
    enabled: isEditing && publishedVersionId !== undefined
  });
  const { data: initiatorRows } = useQuery({
    queryFn: flowApi.findInitiators,
    queryKey: [flowApi.findInitiators.key, { flowId: flow?.id ?? "" }],
    enabled: isEditing
  });
  // The assignee / CC / initiator vocabularies this application registers.
  // Application-wide and immutable for the life of the process, so it is
  // fetched once and shared by the initiator editor, the flow designer, and
  // the client-side deploy pre-check — all three then offer and accept exactly
  // what a deploy will.
  const { data: kindOptions } = useQuery({
    queryFn: flowApi.listKindOptions,
    queryKey: [flowApi.listKindOptions.key, {}],
    staleTime: Infinity
  });

  const {
    data: businessKinds,
    isFetching: loadingBusinessKinds,
    error: businessKindsError
  } = useQuery({
    meta: { shouldShowErrorFeedback: false },
    queryFn: flowApi.listBusinessKinds,
    queryKey: [flowApi.listBusinessKinds.key, {}],
    staleTime: Infinity
  });
  const kind = businessKinds?.find(item => item.kind === draft?.basic.businessKind);

  const isVoidable = !draft?.basic.businessKind || (businessKinds && kind?.isVoidable === true && kind.kind !== VOID_REQUEST_KIND);
  const { data: selectedVoidFlow } = useSelectedVoidFlow(flowTenantId, draft?.basic.voidPolicy === "approval" ? draft.basic.voidFlowCode : undefined);

  useEffect(() => {
    if (!isEditing || draft !== null || versions === undefined || initiatorRows === undefined) {
      return;
    }

    // With at least one deployed version the definition fetch must land
    // first; a flow with no version yet seeds an empty definition.
    if (versions.length > 0 && graph === undefined) {
      return;
    }

    const version = graph?.version ?? null;

    setDraft({
      flowId: flow.id,
      basic: {
        tenantId: flow.tenantId,
        isShared: flow.isShared,
        code: flow.code,
        name: flow.name,
        categoryId: flow.categoryId,
        icon: flow.icon ?? undefined,
        description: flow.description ?? undefined,
        labels: flow.labels ?? {},
        businessKind: flow.businessKind,
        voidPolicy: flow.voidPolicy ?? "disabled",
        voidFlowCode: flow.voidFlowCode ?? undefined,
        businessBinding: flow.businessBinding ?? undefined,
        adminUserIds: flow.adminUserIds,
        isAllInitiationAllowed: flow.isAllInitiationAllowed,
        instanceTitleTemplate: flow.instanceTitleTemplate,
        initiationWindow: flow.initiationWindow ?? undefined
      },
      initiators: initiatorRows.map<InitiatorParams>(row => {
        return { kind: row.kind, ids: row.ids };
      }),
      storageMode: version?.storageMode ?? "json",
      formTableName: graph?.formStorage?.tableName ?? "",
      formStorage: graph?.formStorage,
      formSchema: version?.formSchema ?? null,
      flowDefinition: version?.flowSchema ?? EMPTY_FLOW_DEFINITION
    });
  }, [isEditing, draft, versions, graph, initiatorRows, flow]);

  // Every chain step invalidates the flow list, so the table behind the
  // drawer refreshes on its own once the chain lands; graphs carry the flow's
  // storage tables, which a save may name and a publish may move.
  const chainMeta = {
    shouldShowSuccessFeedback: false,
    invalidates: [[flowApi.findFlows.key] as const, [flowApi.findVersions.key] as const, [flowApi.getGraph.key] as const]
  };
  const create = useMutation({ mutationFn: flowApi.create, meta: chainMeta });
  const update = useMutation({ mutationFn: flowApi.update, meta: chainMeta });
  const deploy = useMutation({ mutationFn: flowApi.deploy, meta: chainMeta });
  const publishVersion = useMutation({ mutationFn: flowApi.publishVersion, meta: chainMeta });
  const previewMigration = useMutation({ mutationFn: flowApi.previewFormMigration, meta: { shouldShowSuccessFeedback: false } });

  // Client-side pre-checks of the server save gates, driving the step gates.
  const projection = useMemo(
    () => draft?.formSchema ? projectFormSchema(draft.formSchema) : null,
    [draft?.formSchema]
  );
  const formGate = useMemo(
    () => draft?.formSchema ? validateApprovalSchema(draft.formSchema, plugins.registries) : null,
    [draft?.formSchema, plugins.registries]
  );
  const fields = useMemo(
    () => draft?.basic.businessKind ? kind?.formFields : projection?.formFields ?? [],
    [draft?.basic.businessKind, kind, projection]
  );
  const flowErrors = useMemo(
    () => draft
      ? validateFlowDefinition(draft.flowDefinition, {
          formFields: fields,
          globalSubjects: plugins.globalSubjects,
          businessKind: draft.basic.businessKind,
          assigneeKinds: kindOptions?.assignees,
          ccKinds: kindOptions?.ccs
        })
      : [],
    [draft, fields, plugins.globalSubjects, kindOptions]
  );
  // A shared flow routes work to people of other tenants, so the editor asks
  // for the tenant before it lists users or departments.
  const editorPlugins = useMemo(
    () => {
      return {
        ...toEditorPlugins(plugins, fields, kindOptions),
        shared: isShared,
        businessKind: draft?.basic.businessKind
      };
    },
    [plugins, fields, kindOptions, isShared, draft?.basic.businessKind]
  );

  const handleBasicChange = useCallback((patch: Partial<FlowDraftBasic>) => {
    setDraft(prev => {
      if (!prev) {
        return prev;
      }

      const basic = { ...prev.basic, ...patch };
      const flowDefinition = patch.businessKind && patch.businessKind !== prev.basic.businessKind
        ? {
            ...prev.flowDefinition,
            nodes: prev.flowDefinition.nodes.map(node => {
              if (!node.data || node.data.rollbackDataStrategy === undefined) {
                return node;
              }

              const updated = structuredClone(node);

              if (updated.data) {
                delete updated.data.rollbackDataStrategy;
              }

              return updated;
            })
          }
        : prev.flowDefinition;
      return {
        ...prev,
        basic,
        flowDefinition
      };
    });
  }, []);
  const handleInitiatorsChange = useCallback((initiators: InitiatorParams[]) => {
    setDraft(prev => prev ? { ...prev, initiators } : prev);
  }, []);
  const handleSchemaChange = useCallback((formSchema: FormSchema) => {
    setDraft(prev => prev ? { ...prev, formSchema } : prev);
  }, []);
  const handleDefinitionChange = useCallback((flowDefinition: FlowDefinition) => {
    setDraft(prev => prev ? { ...prev, flowDefinition } : prev);
  }, []);
  // Choosing table storage proposes a table name from the flow code; a name
  // already typed is kept.
  const handleStorageModeChange = useCallback((storageMode: StorageMode) => {
    setDraft(prev => {
      if (!prev) {
        return prev;
      }

      const formTableName = storageMode === "table" && prev.formTableName.trim() === ""
        ? suggestFormTableName(prev.basic.code)
        : prev.formTableName;

      return {
        ...prev,
        storageMode,
        formTableName
      };
    });
  }, []);
  const handleFormTableNameChange = useCallback((formTableName: string) => {
    setDraft(prev => prev ? { ...prev, formTableName } : prev);
  }, []);

  if (draft === null) {
    return (
      <Flex align="center" justify="center" style={{ height: "100%" }}>
        <Spin />
      </Flex>
    );
  }

  // Alias the narrowed draft so the submit closure below keeps the non-null
  // type (state variables lose narrowing inside async closures).
  const currentDraft = draft;
  const { basic } = currentDraft;
  const windowIssue = windowRuleIssue(basic.initiationWindow);
  const missingField = fields && missingTitleField(basic.instanceTitleTemplate, fields);
  const voidIssue = voidPolicyIssue(basic, isVoidable, selectedVoidFlow);
  const basicValid = !voidIssue && !windowIssue && basic.code.trim() !== ""
    && basic.name.trim() !== ""
    && basic.categoryId !== ""
    && basic.instanceTitleTemplate.trim() !== ""
    && (!basic.businessKind || (kind !== undefined && !missingField))
    && (!basic.businessBinding || Boolean(kind && isBindingValid(basic.businessBinding)))
    && (basic.isAllInitiationAllowed || initiatorsForSubmit(draft).length > 0);
  // Existing tables keep their name, so only a name still to be saved is checked.
  const tableNameIssue = !basic.businessKind && draft.storageMode === "table" && !hasFormTables(draft)
    ? formTableNameIssue(draft.formTableName.trim())
    : undefined;
  const stepValid = [
    basicValid,
    Boolean(kind) || (!missingField && !tableNameIssue && (formGate === null || formGate.valid)),
    flowErrors.length === 0,
    true
  ];
  const currentStepValid = stepValid[step] ?? false;
  const formErrorCount = formGate?.issues.filter(issue => issue.severity === "error").length ?? 0;
  // Why the current step cannot advance, said next to the button it disables.
  // The issues themselves live in each editor's own diagnostics, which locate
  // them, so the step bodies keep their full height.
  const blockedReasons = [
    voidIssue ?? windowIssue ?? (basic.businessKind && missingField ? `单据标题引用的字段「${missingField}」不在业务字段目录中` : "请先完善流程设置中的必填项"),
    missingField ? `单据标题引用的字段「${missingField}」不在表单中` : tableNameIssue ?? `表单存在 ${formErrorCount} 个错误，可在编辑器底部的问题提示中查看并定位`,
    `流程存在 ${flowErrors.length} 个问题，可在画布工具栏的问题提示中查看并定位`,
    undefined
  ];
  const blockedReason = currentStepValid ? undefined : blockedReasons[step];

  /**
   * Settles how existing data moves into the design being saved, before
   * anything is written: renames the designer can tell (a field keeps its
   * node id when its key is edited) are proposed, and any change beyond added
   * fields goes to the user. Answers the rules to deploy with, or undefined
   * when the user backs out.
   */
  async function settleMigration(flowId: string): Promise<FieldMigration[] | undefined> {
    const formSchema = currentDraft.formSchema ?? undefined;
    const baseSchema = publishedGraph?.version?.formSchema;

    // The rows extended by the renames a preview newly suggests; undefined
    // when it suggests none.
    const withRenames = (rows: MigrationRow[], current: FormMigrationPreview): MigrationRow[] | undefined => {
      const renames = Object.entries(suggestRenames(baseSchema, currentDraft.formSchema, current.changes))
        .filter(([key]) => rows.every(row => row.key !== key));

      return renames.length === 0 ? undefined : [...rows, ...initialRows(Object.fromEntries(renames))];
    };

    let rows: MigrationRow[] = [];
    let preview = await previewMigration.mutateAsync({ flowId, formSchema });

    // A detail table's columns are diffed only once the preview reads the
    // table from its source, so pairing a renamed table may pair its columns
    // on the next round. Every round adds rows, so the rounds end.
    for (let next = withRenames(rows, preview); next !== undefined; next = withRenames(rows, preview)) {
      const fields = toFieldMigrations(next, preview.changes);

      rows = next;
      preview = await previewMigration.mutateAsync({
        flowId,
        formSchema,
        formMigration: { fields }
      });
    }

    if (!needsMigrationDialog(preview)) {
      return toFieldMigrations(rows, preview.changes);
    }

    const { promise, resolve } = Promise.withResolvers<FieldMigration[] | undefined>();

    setMigration({
      rows,
      preview,
      resolve
    });

    return promise;
  }

  async function submit(): Promise<void> {
    setSubmitting(true);

    try {
      // Both of these are settings the backend rejects when they contradict
      // their mode: a standalone flow must carry no binding, a flow open to
      // everyone must carry no initiator rules. The in-progress state is
      // dropped only here, so toggling either switch never loses input.
      const { businessKind, businessBinding } = basic;
      const initiators = initiatorsForSubmit(currentDraft);
      const formTableName = formTableNameForSubmit(currentDraft);
      const storageMode = businessKind ? "json" : currentDraft.storageMode;

      // A redesign under table storage moves the flow's existing data, so the
      // user settles how before the chain writes anything.
      let migrationRules: FieldMigration[] = [];

      if (currentDraft.flowId !== undefined && storageMode === "table") {
        const rules = await settleMigration(currentDraft.flowId);

        if (rules === undefined) {
          return;
        }

        migrationRules = rules;
      }

      let flowId: string;

      if (currentDraft.flowId === undefined) {
        const created = await create.mutateAsync({
          tenantId: basic.tenantId,
          isShared: basic.isShared,
          code: basic.code,
          name: basic.name,
          categoryId: basic.categoryId,
          icon: basic.icon,
          description: basic.description,
          labels: basic.labels,
          businessKind,
          businessBinding,
          voidPolicy: basic.voidPolicy ?? "disabled",
          voidFlowCode: basic.voidFlowCode,
          adminUserIds: basic.adminUserIds,
          isAllInitiationAllowed: basic.isAllInitiationAllowed,
          instanceTitleTemplate: basic.instanceTitleTemplate,
          initiators,
          initiationWindow: basic.initiationWindow ?? null,
          formTableName: formTableName || undefined
        });
        flowId = created.id;
      } else {
        const updated = await update.mutateAsync({
          flowId: currentDraft.flowId,
          name: basic.name,
          icon: basic.icon,
          description: basic.description,
          labels: basic.labels,
          businessKind,
          businessBinding,
          voidPolicy: basic.voidPolicy ?? "disabled",
          voidFlowCode: basic.voidFlowCode,
          adminUserIds: basic.adminUserIds,
          isAllInitiationAllowed: basic.isAllInitiationAllowed,
          instanceTitleTemplate: basic.instanceTitleTemplate,
          initiators,
          initiationWindow: basic.initiationWindow ?? null,
          formTableName: formTableName || undefined
        });
        flowId = updated.id;
      }

      const version = await deploy.mutateAsync({
        flowId,
        description: versionDescription.trim() || undefined,
        storageMode,
        flowDefinition: currentDraft.flowDefinition,
        formSchema: businessKind ? undefined : currentDraft.formSchema ?? undefined,
        formMigration: migrationRules.length > 0 ? { fields: migrationRules } : undefined
      });

      if (publishNow) {
        await publishVersion.mutateAsync({ versionId: version.id });
      }

      showSuccessMessage(publishNow ? "流程已部署并发布" : "流程已部署为草稿版本");
      onClose();
    } catch {
      /* surfaced by the http client */
    } finally {
      setSubmitting(false);
    }
  }

  const stepPanes = [
    <BasicStep
      key="basic"
      basic={basic}
      businessKinds={businessKinds}
      businessKindsError={businessKindsError?.message}
      categoryOptions={categoryOptions}
      initiatorKinds={kindOptions?.initiators}
      initiators={draft.initiators}
      isEditing={isEditing}
      isVoidable={isVoidable}
      loadingBusinessKinds={loadingBusinessKinds}
      selectedVoidFlow={selectedVoidFlow}
      onBasicChange={handleBasicChange}
      onInitiatorsChange={handleInitiatorsChange}
    />,
    basic.businessKind
      ? <FieldCatalog key="catalog" fields={kind?.formFields ?? []} title="业务字段目录" />
      : (
          <FormStep
            key="form"
            formTableName={draft.formTableName}
            hasTables={hasFormTables(draft)}
            initialSchema={draft.formSchema ?? undefined}
            registries={plugins.registries}
            storageMode={draft.storageMode}
            tableNameIssue={tableNameIssue}
            onFormTableNameChange={handleFormTableNameChange}
            onSchemaChange={handleSchemaChange}
            onStorageModeChange={handleStorageModeChange}
          />
        ),
    <FlowStep
      key="flow"
      plugins={editorPlugins}
      value={draft.flowDefinition}
      onChange={handleDefinitionChange}
    />,
    <ReviewStep
      key="review"
      businessKindLabel={kind?.label}
      draft={draft}
      fields={kind?.formFields ?? projection?.fields ?? []}
      publishNow={publishNow}
      versionDescription={versionDescription}
      onPublishNowChange={setPublishNow}
      onVersionDescriptionChange={setVersionDescription}
    />
  ];

  return (
    <Flex style={{ height: "100%", flexDirection: "column" }}>
      <div style={{ padding: "12px 32px", borderBottom: "1px solid var(--vef-color-border-secondary)" }}>
        <Steps current={step} items={STEP_ITEMS.map((item, index) => index === 1 && basic.businessKind ? { title: "字段目录" } : item)} size="small" style={{ maxWidth: 720, marginInline: "auto" }} />
      </div>

      <div style={{
        flex: 1,
        minHeight: 0,
        display: "flex",
        flexDirection: "column"
      }}
      >
        {stepPanes.map((pane, index) => {
          // Every pane stays mounted so editor state survives step switches;
          // display toggles visibility only.
          const active = index === step;
          const scrollable = index === 0 || index === 3 || (index === 1 && Boolean(basic.businessKind));

          return (
            <div
              key={index}
              style={{
                display: active ? "flex" : "none",
                flexDirection: "column",
                flex: 1,
                minHeight: 0,
                overflow: scrollable ? "auto" : "hidden",
                padding: scrollable ? "24px 32px" : "16px 24px"
              }}
            >
              {pane}
            </div>
          );
        })}
      </div>

      <Flex
        align="center"
        justify="space-between"
        style={{ padding: "12px 32px", borderTop: "1px solid var(--vef-color-border-secondary)" }}
      >
        <Button disabled={step === 0 || submitting} onClick={() => setStep(prev => prev - 1)}>
          上一步
        </Button>

        <Flex align="center" gap="middle">
          {blockedReason === undefined
            ? null
            : <Text style={{ fontSize: globalCssVars.fontSizeSm }} type="danger">{blockedReason}</Text>}

          {step < STEP_ITEMS.length - 1
            ? (
                <Button disabled={!currentStepValid} type="primary" onClick={() => setStep(prev => prev + 1)}>
                  下一步
                </Button>
              )
            : (
                <Button loading={submitting} type="primary" onClick={() => void submit()}>
                  {publishNow ? "部署并发布" : "部署为草稿"}
                </Button>
              )}
        </Flex>
      </Flex>

      {migration && currentDraft.flowId !== undefined && (
        <FormMigrationDialog
          baseFields={publishedGraph?.version?.formFields}
          draftFields={projection?.formFields}
          flowId={currentDraft.flowId}
          formSchema={currentDraft.formSchema}
          initialPreview={migration.preview}
          initialRows={migration.rows}
          tableName={formTableNameForSubmit(currentDraft)}
          onCancel={() => {
            migration.resolve(undefined);
            setMigration(null);
          }}
          onConfirm={rules => {
            migration.resolve(rules);
            setMigration(null);
          }}
        />
      )}
    </Flex>
  );
}

/**
 * The full-screen flow designer: settings → form → graph → review, submitted
 * as one create/update → deploy → optional publish chain. Remounts per
 * opening so editor seeds never leak between sessions.
 */
export function FlowDesignerDrawer({
  open,
  flow,
  tenantId,
  onClose
}: FlowDesignerDrawerProps) {
  return (
    <Drawer
      destroyOnHidden
      open={open}
      placement="right"
      size="100%"
      styles={{ body: { padding: 0 } }}
      title={flow ? `流程设计 · ${flow.name}` : "新建流程"}
      onClose={onClose}
    >
      {open && <DesignerBody key={flow?.id ?? "create"} flow={flow} tenantId={tenantId} onClose={onClose} />}
    </Drawer>
  );
}
