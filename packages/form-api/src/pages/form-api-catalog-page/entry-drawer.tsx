import type { ReactElement } from "react";

import type { FormApiCandidate, FormApiEntry } from "../../types";
import type { FormApiDraft } from "./model";

import {
  Alert,
  Button,
  Drawer,
  Icon,
  Input,
  InputNumber,
  Spin,
  Switch,
  Tag,
  Text
} from "@vef-framework-react/components";
import { useMutation, useQuery } from "@vef-framework-react/core";
import { CheckIcon, RefreshCwIcon } from "lucide-react";
import { useId, useState } from "react";

import { useFormApi } from "../../api";
import { CandidatePicker } from "./candidate-picker";
import { MappingEditor } from "./mapping-editor";
import {
  createEmptyDraft,
  draftToSaveParams,
  entryToDraft,
  formatEndpoint,
  validateDraft
} from "./model";
import { ParamsEditor } from "./params-editor";
import {
  centeredEmptyCss,
  codeTextCss,
  drawerContentCss,
  drawerFooterCss,
  endpointBannerCss,
  endpointCellCss,
  factCellCss,
  factNameCss,
  factsStripCss,
  factValueCss,
  fieldBlockCss,
  fieldLabelCss,
  fieldPreviewItemCss,
  fieldsPreviewGridCss,
  formGridCss,
  mutedCodeTextCss,
  requiredMarkCss,
  sectionCardCss,
  sectionDescCss,
  sectionHeaderCss,
  sectionTitleCss
} from "./styles";

const DRAWER_WIDTH = 760;

export interface EntryDrawerProps {
  open: boolean;
  entry: FormApiEntry | null;
  onClose: () => void;
  onSaved: () => void;
}

function EntryDrawerForm({
  entry,
  onClose,
  onSaved
}: {
  entry: FormApiEntry | null;
  onClose: () => void;
  onSaved: () => void;
}): ReactElement {
  const api = useFormApi();
  const titleId = useId();
  const isEdit = entry !== null;
  const drawerTitle = isEdit ? "编辑表单接口" : "新增表单接口";
  const [draft, setDraft] = useState<FormApiDraft>(() => entry ? entryToDraft(entry) : createEmptyDraft());
  const [pickingCandidate, setPickingCandidate] = useState(() => entry === null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const hasEndpoint = draft.resource.length > 0 && draft.action.length > 0;
  const describeParams = {
    resource: draft.resource,
    action: draft.action,
    version: draft.version || "v1"
  };

  const {
    data: description,
    error: describeError,
    isLoading: isDescribing
  } = useQuery({
    enabled: hasEndpoint,
    meta: { shouldShowErrorFeedback: false },
    queryFn: api.describeOperation,
    queryKey: [api.describeOperation.key, describeParams]
  });

  const createMutation = useMutation({
    meta: { shouldShowErrorFeedback: false },
    mutationFn: api.create
  });
  const updateMutation = useMutation({
    meta: { shouldShowErrorFeedback: false },
    mutationFn: api.update
  });
  const isSaving = createMutation.isPending || updateMutation.isPending;

  function handlePickCandidate(candidate: FormApiCandidate) {
    const isSame = draft.resource === candidate.resource
      && draft.action === candidate.action
      && (draft.version || "v1") === (candidate.version || "v1");

    setDraft(current => {
      if (isSame) {
        return current;
      }

      return {
        ...current,
        resource: candidate.resource,
        action: candidate.action,
        version: candidate.version || "v1",
        params: [],
        mapping: {}
      };
    });
    setPickingCandidate(false);
    setSubmitError(null);
  }

  async function handleSubmit() {
    const localError = validateDraft(draft);

    if (localError !== null) {
      setSubmitError(localError);
      return;
    }

    setSubmitError(null);
    const payload = draftToSaveParams(draft);

    try {
      if (isEdit) {
        await updateMutation.mutateAsync(payload);
      } else {
        await createMutation.mutateAsync(payload);
      }

      onSaved();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "保存失败，请检查配置后重试");
    }
  }

  const endpointText = hasEndpoint ? formatEndpoint(draft.resource, draft.action) : "";
  const isOperationUsable = description !== undefined && description.kind === "rpc" && description.readOnly;

  return (
    <Drawer
      destroyOnHidden
      open
      aria-labelledby={titleId}
      size={DRAWER_WIDTH}
      title={<span id={titleId}>{drawerTitle}</span>}
      footer={(
        <div css={drawerFooterCss}>
          <Button disabled={isSaving} onClick={onClose}>取消</Button>

          <Button
            icon={<Icon component={CheckIcon} />}
            loading={isSaving}
            type="primary"
            onClick={handleSubmit}
          >
            保存
          </Button>
        </div>
      )}
      onClose={onClose}
    >
      <div css={drawerContentCss}>
        {submitError && <Alert showIcon title={submitError} type="error" />}

        <section css={sectionCardCss}>
          <div css={sectionHeaderCss}>
            <span css={sectionTitleCss}>接口与事实</span>

            {hasEndpoint && (
              <Button
                icon={<Icon component={RefreshCwIcon} />}
                size="small"
                onClick={() => setPickingCandidate(openPicker => !openPicker)}
              >
                {pickingCandidate ? "收起候选列表" : "更换接口"}
              </Button>
            )}
          </div>

          {hasEndpoint && (
            <div css={endpointBannerCss}>
              <div css={endpointCellCss}>
                <span css={codeTextCss}>{endpointText}</span>
                <Tag>{draft.version || "v1"}</Tag>
              </div>

              {description && (
                <Tag color={isOperationUsable ? "success" : "error"}>
                  {isOperationUsable ? "只读 RPC" : "不可用"}
                </Tag>
              )}
            </div>
          )}

          {pickingCandidate && (
            <CandidatePicker
              selectedEndpoint={hasEndpoint ? describeParams : undefined}
              onSelect={handlePickCandidate}
            />
          )}

          {hasEndpoint && isDescribing && (
            <div css={centeredEmptyCss}>
              <Spin />
            </div>
          )}

          {hasEndpoint && describeError && (
            <Alert
              showIcon
              description="当前引用的接口已不存在或无法读取描述，请点击“更换接口”重新选择。"
              title={describeError.message || "无法获取接口描述"}
              type="warning"
            />
          )}

          {hasEndpoint && description && !isOperationUsable && (
            <Alert
              showIcon
              description="表单接口目录仅允许收录声明为只读的 RPC 接口，请点击“更换接口”重新选择。"
              title="该接口当前不符合只读 RPC 要求"
              type="warning"
            />
          )}

          {hasEndpoint && description && (
            <>
              <div css={factsStripCss}>
                <div css={factCellCss}>
                  <span css={factNameCss}>所需权限</span>

                  <span css={factValueCss} title={description.permission || "无"}>
                    {description.permission || "无"}
                  </span>
                </div>

                <div css={factCellCss}>
                  <span css={factNameCss}>返回结构</span>

                  <span css={factValueCss}>
                    {description.resultDeclared ? "已声明" : "未声明"}
                  </span>
                </div>

                <div css={factCellCss}>
                  <span css={factNameCss}>推导记录字段</span>

                  <span css={factValueCss}>
                    {description.resultDeclared ? `${description.fields.length} 个` : "—"}
                  </span>
                </div>
              </div>

              {description.resultDeclared && description.fields.length > 0 && (
                <div css={fieldBlockCss}>
                  <span css={fieldLabelCss}>推导出的记录字段（只读）</span>

                  <div css={fieldsPreviewGridCss}>
                    {description.fields.map(field => (
                      <div key={field.path} css={fieldPreviewItemCss}>
                        <Text ellipsis>{field.label}</Text>
                        <span css={mutedCodeTextCss}>{field.path}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        <section css={sectionCardCss}>
          <span css={sectionTitleCss}>基本信息</span>

          <div css={formGridCss}>
            <div css={fieldBlockCss}>
              <span css={fieldLabelCss}>
                <span>显示名称</span>
                <span css={requiredMarkCss}>*</span>
              </span>

              <Input
                aria-label="显示名称"
                maxLength={128}
                placeholder="设计器中显示的接口名称，如 职员列表"
                value={draft.label}
                onChange={event => setDraft(current => {
                  return { ...current, label: event.target.value };
                })}
              />
            </div>

            <div css={fieldBlockCss}>
              <span css={fieldLabelCss}>分组</span>

              <Input
                aria-label="分组"
                maxLength={64}
                placeholder="选择器分组，如 主数据、组织人事"
                value={draft.groupName}
                onChange={event => setDraft(current => {
                  return { ...current, groupName: event.target.value };
                })}
              />
            </div>

            <div css={fieldBlockCss}>
              <span css={fieldLabelCss}>排序</span>

              <InputNumber
                aria-label="排序"
                style={{ width: "100%" }}
                value={draft.sortOrder}
                onChange={next => setDraft(current => {
                  return { ...current, sortOrder: typeof next === "number" ? next : 0 };
                })}
              />
            </div>

            <div css={fieldBlockCss}>
              <span css={fieldLabelCss}>启用状态</span>

              <div>
                <Switch
                  aria-label="在设计器目录中启用"
                  checked={draft.isEnabled}
                  checkedChildren="启用"
                  unCheckedChildren="停用"
                  onChange={checked => setDraft(current => {
                    return { ...current, isEnabled: checked };
                  })}
                />
              </div>
            </div>
          </div>

          <div css={fieldBlockCss}>
            <span css={fieldLabelCss}>说明</span>

            <Input.TextArea
              aria-label="说明"
              maxLength={512}
              placeholder="一行说明，帮助表单设计人员理解该接口用途与权限约束（可选）"
              rows={2}
              value={draft.description}
              onChange={event => setDraft(current => {
                return { ...current, description: event.target.value };
              })}
            />
          </div>
        </section>

        <section css={sectionCardCss}>
          <div css={sectionHeaderCss}>
            <span css={sectionTitleCss}>开放参数</span>
          </div>

          {hasEndpoint
            ? (
                <ParamsEditor
                  description={description}
                  value={draft.params}
                  onChange={params => setDraft(current => {
                    return { ...current, params };
                  })}
                />
              )
            : <span css={sectionDescCss}>请先选择候选接口，随后按接口描述勾选需要开放的参数。</span>}
        </section>

        <section css={sectionCardCss}>
          <span css={sectionTitleCss}>选项映射</span>

          {hasEndpoint
            ? (
                <MappingEditor
                  fields={description?.fields ?? []}
                  resultDeclared={description?.resultDeclared === true}
                  value={draft.mapping}
                  onChange={mapping => setDraft(current => {
                    return { ...current, mapping };
                  })}
                />
              )
            : <span css={sectionDescCss}>选择接口后，可配置选项显示文本、值、层级与禁用键映射。</span>}
        </section>
      </div>
    </Drawer>
  );
}

export function EntryDrawer({
  entry,
  onClose,
  onSaved,
  open
}: EntryDrawerProps): ReactElement | null {
  if (!open) {
    return null;
  }

  return (
    <EntryDrawerForm
      key={entry?.id ?? "create"}
      entry={entry}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
