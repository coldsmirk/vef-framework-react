import type { ReactElement } from "react";

import type { FormApiCandidate, FormApiEntry } from "../../types";
import type { FormApiEndpoint, FormApiFormValues } from "./model";

import {
  Alert,
  Button,
  FormDrawer,
  Grid,
  Icon,
  Labeled,
  Spin,
  Tag,
  Text,
  useFormContext
} from "@vef-framework-react/components";
import { useMutation, useQuery } from "@vef-framework-react/core";
import { CheckIcon, RefreshCwIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { useFormApi } from "../../api";
import { CandidatePicker } from "./candidate-picker";
import { MappingEditor } from "./mapping-editor";
import {
  createEmptyFormValues,
  entryToFormValues,
  formatEndpoint,
  formValuesToSaveParams,
  validateEndpoint,
  validateLabel,
  validateParams
} from "./model";
import { ParamsEditor } from "./params-editor";
import {
  centeredEmptyCss,
  codeTextCss,
  drawerContentCss,
  endpointBannerCss,
  endpointCellCss,
  factCellCss,
  factNameCss,
  factsStripCss,
  factValueCss,
  fieldPreviewItemCss,
  fieldsPreviewGridCss,
  mutedCodeTextCss,
  sectionCardCss,
  sectionDescCss,
  sectionHeaderCss,
  sectionTitleCss
} from "./styles";

const DRAWER_WIDTH = 760;
const SUBMIT_BUTTON_PROPS = {
  children: "保存",
  icon: <Icon component={CheckIcon} />
};

export interface EntryDrawerProps {
  open: boolean;
  entry: FormApiEntry | null;
  onClose: () => void;
  onSaved: () => void;
}

interface EntryFormBodyProps {
  initialPickingCandidate: boolean;
  submitError: string | null;
  onClearSubmitError: () => void;
}

function EntryFormBody({
  initialPickingCandidate,
  onClearSubmitError,
  submitError
}: EntryFormBodyProps): ReactElement {
  const api = useFormApi();
  const form = useFormContext<FormApiFormValues>();
  const [pickingCandidate, setPickingCandidate] = useState(initialPickingCandidate);

  return (
    <form.Subscribe selector={state => state.values.endpoint}>
      {endpoint => (
        <EntryFormSections
          api={api}
          endpoint={endpoint}
          pickingCandidate={pickingCandidate}
          submitError={submitError}
          onClearSubmitError={onClearSubmitError}
          onClosePickingCandidate={() => setPickingCandidate(false)}
          onTogglePickingCandidate={() => setPickingCandidate(current => !current)}
        />
      )}
    </form.Subscribe>
  );
}

interface EntryFormSectionsProps {
  api: ReturnType<typeof useFormApi>;
  endpoint: FormApiEndpoint | null;
  pickingCandidate: boolean;
  submitError: string | null;
  onClearSubmitError: () => void;
  onTogglePickingCandidate: () => void;
  onClosePickingCandidate: () => void;
}

function EntryFormSections({
  api,
  endpoint,
  onClearSubmitError,
  onClosePickingCandidate,
  onTogglePickingCandidate,
  pickingCandidate,
  submitError
}: EntryFormSectionsProps): ReactElement {
  const form = useFormContext<FormApiFormValues>();
  const hasEndpoint = endpoint !== null && endpoint.resource.length > 0 && endpoint.action.length > 0;
  const describeParams = {
    resource: endpoint?.resource ?? "",
    action: endpoint?.action ?? "",
    version: endpoint?.version || "v1"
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

  const endpointText = hasEndpoint ? formatEndpoint(endpoint.resource, endpoint.action) : "";
  const isOperationUsable = description !== undefined && description.kind === "rpc" && description.readOnly;

  return (
    <div css={drawerContentCss}>
      {submitError && <Alert showIcon title={submitError} type="error" />}

      <form.AppField name="endpoint" validators={{ onChange: validateEndpoint }}>
        {field => {
          function handlePickCandidate(candidate: FormApiCandidate) {
            const current = field.state.value;
            const nextVersion = candidate.version || "v1";
            const isSame = current !== null
              && current.resource === candidate.resource
              && current.action === candidate.action
              && (current.version || "v1") === nextVersion;

            if (!isSame) {
              field.handleChange({
                resource: candidate.resource,
                action: candidate.action,
                version: nextVersion
              });
              form.setFieldValue("params", []);
              form.setFieldValue("mapping", {});
            }

            onClosePickingCandidate();
            onClearSubmitError();
          }

          return (
            <section css={sectionCardCss}>
              <div css={sectionHeaderCss}>
                <span css={sectionTitleCss}>接口与事实</span>

                {hasEndpoint && (
                  <Button
                    icon={<Icon component={RefreshCwIcon} />}
                    size="small"
                    onClick={onTogglePickingCandidate}
                  >
                    {pickingCandidate ? "收起候选列表" : "更换接口"}
                  </Button>
                )}
              </div>

              {hasEndpoint && (
                <div css={endpointBannerCss}>
                  <div css={endpointCellCss}>
                    <span css={codeTextCss}>{endpointText}</span>
                    <Tag>{endpoint.version || "v1"}</Tag>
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

              {field.state.meta.errors.length > 0
                && <Text role="alert" type="danger">{String(field.state.meta.errors[0])}</Text>}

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
                        {description.resultDeclared
                          ? `${description.fields.length} 个${description.arrayFields.length > 0 ? ` · ${description.arrayFields.length} 个数组` : ""}`
                          : "—"}
                      </span>
                    </div>
                  </div>

                  {description.resultDeclared && description.fields.length > 0 && (
                    <Labeled label="推导出的记录字段（只读）">
                      <div css={fieldsPreviewGridCss}>
                        {description.fields.map(recordField => (
                          <div key={recordField.path} css={fieldPreviewItemCss}>
                            <Text ellipsis>{recordField.label}</Text>
                            <span css={mutedCodeTextCss}>{recordField.path}</span>
                          </div>
                        ))}
                      </div>
                    </Labeled>
                  )}

                  {description.resultDeclared && description.arrayFields.length > 0 && (
                    <Labeled label="推导出的数组字段（只读）">
                      <div css={fieldsPreviewGridCss}>
                        {description.arrayFields.map(arrayField => (
                          <div key={arrayField.path} css={fieldPreviewItemCss}>
                            <Text ellipsis>{arrayField.label}</Text>
                            <span css={mutedCodeTextCss}>{arrayField.path}</span>
                          </div>
                        ))}
                      </div>
                    </Labeled>
                  )}
                </>
              )}
            </section>
          );
        }}
      </form.AppField>

      <section css={sectionCardCss}>
        <span css={sectionTitleCss}>基本信息</span>

        <Grid columnGap="small">
          <Grid.Item span={12}>
            <form.AppField name="label" validators={{ onChange: validateLabel }}>
              {field => (
                <field.Input
                  required
                  aria-label="显示名称"
                  label="显示名称"
                  maxLength={128}
                  placeholder="设计器中显示的接口名称，如 职员列表"
                />
              )}
            </form.AppField>
          </Grid.Item>

          <Grid.Item span={12}>
            <form.AppField name="groupName">
              {field => (
                <field.Input
                  aria-label="分组"
                  label="分组"
                  maxLength={64}
                  placeholder="选择器分组，如 主数据、组织人事"
                />
              )}
            </form.AppField>
          </Grid.Item>

          <Grid.Item span={12}>
            <form.AppField name="sortOrder">
              {field => (
                <field.InputNumber
                  aria-label="排序"
                  label="排序"
                />
              )}
            </form.AppField>
          </Grid.Item>

          <Grid.Item span={12}>
            <form.AppField name="isEnabled">
              {field => (
                <field.Bool
                  falseLabel="停用"
                  label="启用状态"
                  trueLabel="启用"
                  variant="switch"
                />
              )}
            </form.AppField>
          </Grid.Item>

          <Grid.Item span={24}>
            <form.AppField name="description">
              {field => (
                <field.TextArea
                  aria-label="说明"
                  label="说明"
                  maxLength={512}
                  placeholder="一行说明，帮助表单设计人员理解该接口用途与权限约束（可选）"
                  rows={2}
                />
              )}
            </form.AppField>
          </Grid.Item>
        </Grid>
      </section>

      <section css={sectionCardCss}>
        <div css={sectionHeaderCss}>
          <span css={sectionTitleCss}>开放参数</span>
        </div>

        <form.AppField name="params" validators={{ onChange: validateParams }}>
          {field => (
            <>
              {hasEndpoint
                ? (
                    <ParamsEditor
                      description={description}
                      value={field.state.value}
                      onChange={field.handleChange}
                    />
                  )
                : <span css={sectionDescCss}>请先选择候选接口，随后按接口描述勾选需要开放的参数。</span>}

              {field.state.meta.errors.length > 0
                && <Text role="alert" type="danger">{String(field.state.meta.errors[0])}</Text>}
            </>
          )}
        </form.AppField>
      </section>

      <section css={sectionCardCss}>
        <span css={sectionTitleCss}>选项映射</span>

        <form.AppField name="mapping">
          {field => hasEndpoint
            ? (
                <MappingEditor
                  arrayFields={description?.arrayFields ?? []}
                  fields={description?.fields ?? []}
                  resultDeclared={description?.resultDeclared === true}
                  value={field.state.value}
                  onChange={field.handleChange}
                />
              )
            : <span css={sectionDescCss}>选择接口后，可配置选项显示文本、值、层级与禁用键映射。</span>}
        </form.AppField>
      </section>
    </div>
  );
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
  const isEdit = entry !== null;
  const drawerTitle = isEdit ? "编辑表单接口" : "新增表单接口";
  const initialValues = useMemo<FormApiFormValues>(
    () => entry ? entryToFormValues(entry) : createEmptyFormValues(),
    [entry]
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  const createMutation = useMutation({
    meta: { shouldShowErrorFeedback: false },
    mutationFn: api.create
  });
  const updateMutation = useMutation({
    meta: { shouldShowErrorFeedback: false },
    mutationFn: api.update
  });
  const isSaving = createMutation.isPending || updateMutation.isPending;

  async function handleSubmit(values: FormApiFormValues) {
    setSubmitError(null);
    const payload = formValuesToSaveParams(values);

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

  return (
    <FormDrawer<FormApiFormValues>
      open
      defaultValues={initialValues}
      disabled={isSaving}
      formLayout={{ layout: "vertical" }}
      submitButtonProps={SUBMIT_BUTTON_PROPS}
      title={drawerTitle}
      width={DRAWER_WIDTH}
      renderActions={(_formApi, { submitButton }) => (
        <>
          <Button disabled={isSaving} onClick={onClose}>取消</Button>
          {submitButton}
        </>
      )}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <EntryFormBody
        initialPickingCandidate={!isEdit}
        submitError={submitError}
        onClearSubmitError={() => setSubmitError(null)}
      />
    </FormDrawer>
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
