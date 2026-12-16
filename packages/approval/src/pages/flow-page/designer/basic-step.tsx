import type { KindDescriptor } from "@vef-framework-react/approval-flow-editor";

import type { BusinessKindDescriptor, Flow, InitiatorKind, InitiatorParams } from "../../../types";
import type { CategoryTreeOption } from "../../category-page/form";
import type { FlowDraftBasic, FlowMode } from "./types";

import { WindowPreview, WindowRuleEditor } from "@vef-framework-react/calendar";
import {
  Button,
  Card,
  Flex,
  globalCssVars,
  Grid,
  Icon,
  IconPicker,
  Input,
  Labeled,
  LabelsEditor,
  Radio,
  Select,
  Stack,
  Switch,
  Text,
  TreeSelect
} from "@vef-framework-react/components";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRef } from "react";

import { PrincipalSelect } from "../../../components";
import { BUILTIN_INITIATOR_KINDS, VOID_REQUEST_KIND } from "../../../types";
import { VoidPolicySection } from "./void-policy";

/**
 * The initiator rule rows: each row is one kind plus the ids it selects;
 * rules are OR-combined by the engine.
 *
 * The kinds come from the application's registered resolvers, so a host kind
 * — "any ward supervisor", resolved from the applicant at run time — is
 * offered here with no change to this component. A kind whose selection mode
 * takes no input renders no picker at all and carries no ids, which is exactly
 * what the server's save-time validation expects.
 */
function InitiatorsEditor({
  initiators,
  kinds,
  onChange
}: {
  initiators: InitiatorParams[];
  kinds: ReadonlyArray<KindDescriptor<InitiatorKind>>;
  onChange: (next: InitiatorParams[]) => void;
}) {
  const kindIndex = new Map(kinds.map(descriptor => [descriptor.kind, descriptor]));
  const kindOptions = kinds.map(descriptor => {
    return { label: descriptor.label, value: descriptor.kind };
  });

  function updateRow(index: number, patch: Partial<InitiatorParams>): void {
    onChange(initiators.map((row, i) => i === index ? { ...row, ...patch } : row));
  }

  return (
    <Stack gap={8}>
      {initiators.map((row, index) => {
        const descriptor = kindIndex.get(row.kind);

        return (
          // Rows have no identity beyond their position.
          <Flex key={index} align="center" gap="small">
            <Select
              options={kindOptions}
              style={{ width: 120, flexShrink: 0 }}
              value={row.kind}
              onChange={kind => updateRow(index, { kind, ids: [] })}
            />

            <div style={{ flex: 1, minWidth: 0 }}>
              {descriptor === undefined
                ? <span style={{ color: globalCssVars.colorErrorText }}>{`当前应用未注册该类型：${row.kind}`}</span>
                : descriptor.selection === "none"
                  ? <span style={{ color: globalCssVars.colorTextTertiary }}>该类型按发起人自动解析，无需选择</span>
                  : (
                      <PrincipalSelect
                        kind={row.kind}
                        selection={descriptor.selection}
                        value={row.ids}
                        onChange={ids => updateRow(index, { ids })}
                      />
                    )}
            </div>

            <Button
              icon={<Icon component={Trash2Icon} />}
              onClick={() => onChange(initiators.filter((_, i) => i !== index))}
            />
          </Flex>
        );
      })}

      <Button
        block
        icon={<Icon component={PlusIcon} />}
        type="dashed"
        onClick={() => onChange([...initiators, { kind: kinds[0]?.kind ?? "user", ids: [] }])}
      >
        添加发起规则
      </Button>
    </Stack>
  );
}

export interface BasicStepProps {
  basic: FlowDraftBasic;
  businessKinds?: BusinessKindDescriptor[];
  loadingBusinessKinds: boolean;
  businessKindsError?: string;
  isVoidable: boolean | undefined;
  selectedVoidFlow?: Flow | null;
  initiators: InitiatorParams[];
  /**
   * The initiator kinds this application registers, from
   * `approval/flow.list_kind_options`. Omitted (or still loading) falls back
   * to the framework built-ins.
   */
  initiatorKinds?: ReadonlyArray<KindDescriptor<InitiatorKind>>;
  categoryOptions: CategoryTreeOption[];
  /**
   * The flow type, its business kind, its code and whether it is shared are
   * immutable after creation.
   */
  isEditing: boolean;
  onBasicChange: (patch: Partial<FlowDraftBasic>) => void;
  onInitiatorsChange: (next: InitiatorParams[]) => void;
}

const FLOW_MODE_OPTIONS: Array<{ label: string; value: FlowMode }> = [
  { label: "表单流程", value: "form" },
  { label: "业务流程", value: "business" }
];

/**
 * What a business kind's descriptor says about the flow's code: a single-flow
 * kind fixes it, any other kind leaves it to the designer.
 */
function codeHint(isEditing: boolean, mode: FlowMode, kind: BusinessKindDescriptor | undefined): string {
  if (kind?.flowCode) {
    return `由业务类型「${kind.label}」决定，业务模块按此编码发起审批`;
  }

  if (isEditing) {
    return "流程编码创建后不可修改";
  }

  return mode === "business" && kind
    ? "该业务类型可配置多条流程，业务配置按编码选择使用哪一条；创建后不可修改"
    : "唯一标识，创建后不可修改";
}

/**
 * How the chosen kind writes approval state back, as its descriptor declares.
 */
function bindingHint(kind: BusinessKindDescriptor): string {
  return kind.binding
    ? `审批状态回写到业务表 ${kind.binding.tableName} 的 ${kind.binding.statusColumn} 列`
    : "该业务类型不回写业务表";
}

/**
 * Step 1 — the flow's settings: its type, identity, labels and initiation
 * permission. A business flow takes its fields, its write-back and possibly
 * its code from the kind's descriptor. Everything here lands in
 * `create`/`update`; the deployable definition follows in the next steps.
 */
export function BasicStep({
  basic,
  businessKinds,
  loadingBusinessKinds,
  businessKindsError,
  isVoidable,
  selectedVoidFlow,
  initiators,
  initiatorKinds,
  categoryOptions,
  isEditing,
  onBasicChange,
  onInitiatorsChange
}: BasicStepProps) {
  const previousWindow = useRef(basic.initiationWindow);
  const kind = businessKinds?.find(item => item.kind === basic.businessKind);

  // The code and the name follow the kind: a single-flow kind's code replaces
  // the input, and a name still equal to the previous kind's label follows
  // the next one. Neither overwrites what the designer typed.
  function changeKind(next: BusinessKindDescriptor | undefined, mode: FlowMode): void {
    const supported = !next || (next.kind !== VOID_REQUEST_KIND && next.isVoidable);
    const nameFollowsKind = basic.name.trim() === "" || basic.name === kind?.label;

    onBasicChange({
      mode,
      businessKind: next?.kind,
      code: next?.flowCode ?? (kind?.flowCode ? "" : basic.code),
      name: nameFollowsKind ? next?.label ?? "" : basic.name,
      ...!supported && { voidPolicy: "disabled", voidFlowCode: undefined }
    });
  }

  return (
    <Stack
      gap={16}
      style={{
        maxWidth: 920,
        marginInline: "auto",
        width: "100%"
      }}
    >
      <Card title="基本信息">
        <Grid columnGap="small" rowGap={12}>
          <Grid.Item span={basic.mode === "business" ? 12 : 24}>
            <Labeled
              required
              label="流程类型"
              hint={isEditing
                ? "创建后不可修改"
                : basic.mode === "business"
                  ? "由业务模块发起，字段与状态回写由业务类型决定"
                  : "自行设计表单，由用户直接发起"}
            >
              <Radio.Group
                aria-label="流程类型"
                disabled={isEditing}
                options={FLOW_MODE_OPTIONS}
                optionType="button"
                value={basic.mode}
                onChange={event => changeKind(undefined, event.target.value as FlowMode)}
              />
            </Labeled>
          </Grid.Item>

          {basic.mode === "business" && (
            <Grid.Item span={12}>
              <Labeled required hint={kind ? bindingHint(kind) : undefined} label="业务类型">
                <Select<string>
                  aria-busy={loadingBusinessKinds}
                  aria-label="业务类型"
                  disabled={isEditing}
                  loading={loadingBusinessKinds}
                  options={businessKinds?.map(item => { return { value: item.kind, label: item.label }; })}
                  placeholder="选择业务类型"
                  showSearch={{ optionFilterProp: "label" }}
                  style={{ width: "100%" }}
                  value={basic.businessKind}
                  onChange={value => changeKind(businessKinds?.find(item => item.kind === value), "business")}
                />
              </Labeled>

              {businessKindsError && <Text role="alert" type="danger">{`业务类型加载失败：${businessKindsError}`}</Text>}

              {basic.businessKind && !kind && businessKinds
                && <Text type="danger">该业务类型已不可用。</Text>}
            </Grid.Item>
          )}

          <Grid.Item span={12}>
            <Labeled required hint={codeHint(isEditing, basic.mode, kind)} label="流程编码">
              <Input
                disabled={isEditing || Boolean(kind?.flowCode)}
                placeholder="如 leave-request"
                value={basic.code}
                onChange={event => onBasicChange({ code: event.target.value })}
              />
            </Labeled>
          </Grid.Item>

          <Grid.Item span={12}>
            <Labeled required label="流程名称">
              <Input
                placeholder="如 请假审批"
                value={basic.name}
                onChange={event => onBasicChange({ name: event.target.value })}
              />
            </Labeled>
          </Grid.Item>

          <Grid.Item span={12}>
            <Labeled required label="所属分类">
              <TreeSelect
                placeholder="选择流程分类"
                style={{ width: "100%" }}
                treeData={categoryOptions}
                value={basic.categoryId || undefined}
                onChange={categoryId => onBasicChange({ categoryId })}
              />
            </Labeled>
          </Grid.Item>

          <Grid.Item span={12}>
            <Labeled label="图标">
              <IconPicker
                allowClear
                placeholder="选择图标（可选）"
                style={{ width: "100%" }}
                value={basic.icon}
                onChange={icon => onBasicChange({ icon: icon ?? undefined })}
              />
            </Labeled>
          </Grid.Item>

          <Grid.Item span={24}>
            <Labeled
              label="全局流程"
              hint={isEditing
                ? "创建后不可修改"
                : "开启后所有机构都可发起，审批人与抄送人可以指定其他机构的用户或部门。创建后不可修改"}
            >
              {/* Labeled stretches its children to the column; a switch keeps its own width. */}
              <Flex>
                <Switch
                  aria-label="全局流程"
                  checked={basic.isShared}
                  disabled={isEditing}
                  onChange={isShared => onBasicChange({ isShared })}
                />
              </Flex>
            </Labeled>
          </Grid.Item>

          <Grid.Item span={24}>
            <Labeled
              required
              hint="支持 {{.flowName}} / {{.instanceNo}} / {{.applicantName}} / {{.formData.字段}} 模板变量"
              label="单据标题模板"
            >
              <Input
                placeholder="如 {{.applicantName}}的请假申请（{{.instanceNo}}）"
                value={basic.instanceTitleTemplate}
                onChange={event => onBasicChange({ instanceTitleTemplate: event.target.value })}
              />
            </Labeled>
          </Grid.Item>

          <Grid.Item span={24}>
            <Labeled label="流程描述">
              <Input.TextArea
                maxLength={500}
                placeholder="描述该流程的用途（可选）"
                rows={2}
                value={basic.description ?? ""}
                onChange={event => onBasicChange({ description: event.target.value || undefined })}
              />
            </Labeled>
          </Grid.Item>

          <Grid.Item span={24}>
            <Labeled hint="管理员可作为空审批人/超时的兜底处理人" label="流程管理员">
              <PrincipalSelect
                kind="user"
                value={basic.adminUserIds}
                onChange={adminUserIds => onBasicChange({ adminUserIds })}
              />
            </Labeled>
          </Grid.Item>
        </Grid>
      </Card>

      <Card title="流程标签">
        <Stack gap={8}>
          <Text style={{ fontSize: globalCssVars.fontSizeSm }} type="secondary">
            标签用于业务方自定义筛选，例如所属应用（app: crm）或移动端可发起（mobile）。列表与发起接口均支持按标签过滤。
          </Text>

          <LabelsEditor value={basic.labels} onChange={labels => onBasicChange({ labels })} />
        </Stack>
      </Card>

      <Card title="发起权限">
        <Stack gap={12}>
          <Flex align="center" gap="small">
            <Switch
              checked={basic.isAllInitiationAllowed}
              onChange={isAllInitiationAllowed => onBasicChange({ isAllInitiationAllowed })}
            />

            <Text>所有人可发起</Text>
          </Flex>

          {!basic.isAllInitiationAllowed
            && (
              <InitiatorsEditor
                initiators={initiators}
                kinds={initiatorKinds ?? BUILTIN_INITIATOR_KINDS}
                onChange={onInitiatorsChange}
              />
            )}
        </Stack>
      </Card>

      <VoidPolicySection basic={basic} isVoidable={isVoidable} selected={selectedVoidFlow} onChange={onBasicChange} />

      <Card title="发起时段">
        <Stack gap={12}>
          <Radio.Group
            aria-label="发起时段"
            options={[{ label: "不限", value: "any" }, { label: "限定时段", value: "limited" }]}
            optionType="button"
            value={basic.initiationWindow ? "limited" : "any"}
            onChange={event => {
              previousWindow.current = basic.initiationWindow ?? previousWindow.current;
              onBasicChange({ initiationWindow: event.target.value === "limited" ? previousWindow.current ?? { windows: [{}] } : undefined });
            }}
          />

          {basic.initiationWindow && (
            <>
              <WindowRuleEditor value={basic.initiationWindow} onChange={initiationWindow => onBasicChange({ initiationWindow })} />
              <WindowPreview rule={basic.initiationWindow} />
            </>
          )}
        </Stack>
      </Card>

    </Stack>
  );
}
