import type { DataSourceApiParamLocation, DynamicValue, LinkageContextSource } from "@vef-framework-react/form-editor";
import type { ReactElement } from "react";

import type {
  FormApiOperationDescription,
  FormApiOperationParam,
  FormApiParamConfig
} from "../../types";

import { Button, Checkbox, Grid, Icon, Input, Labeled, Select, Stack, Tag, Text } from "@vef-framework-react/components";
import { ContextDynamicValueEditor } from "@vef-framework-react/form-editor";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "lucide-react";
import { useState } from "react";

import { inferLiteralType, moveArrayItem, paramIdentity } from "./model";
import {
  availableParamGridCss,
  availableParamLeftCss,
  availableParamRightCss,
  availableParamRowCss,
  codeTextCss,
  openAddRowCss,
  sectionDescCss,
  selectedParamCardCss,
  selectedParamHeaderCss,
  selectedParamOrderCss,
  selectedParamTitleCss
} from "./styles";

const CHANNEL_STYLE = { width: 112, flexShrink: 0 } as const;

export interface ParamsEditorProps {
  contextSources: readonly LinkageContextSource[];
  description: FormApiOperationDescription | undefined;
  value: FormApiParamConfig[];
  onChange: (next: FormApiParamConfig[]) => void;
}

export function ParamsEditor({
  contextSources,
  description,
  onChange,
  value
}: ParamsEditorProps): ReactElement {
  const paramsOpen = description?.paramsOpen === true;
  const metaOpen = description?.metaOpen === true;
  const [customChannel, setCustomChannel] = useState<DataSourceApiParamLocation>("params");
  const [customName, setCustomName] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);

  const effectiveCustomChannel: DataSourceApiParamLocation = paramsOpen && metaOpen
    ? customChannel
    : metaOpen
      ? "meta"
      : "params";

  const availableParams: FormApiOperationParam[] = [
    ...description?.params ?? [],
    ...description?.meta ?? []
  ];
  const schemaByKey = new Map(availableParams.map(item => [paramIdentity(item.in, item.name), item]));
  const selectedKeys = new Set(value.map(item => paramIdentity(item.in, item.name)));

  function toggleAvailableParam(param: FormApiOperationParam, checked: boolean) {
    const key = paramIdentity(param.in, param.name);

    if (checked) {
      if (selectedKeys.has(key)) {
        return;
      }

      onChange([...value, { in: param.in, name: param.name }]);
    } else {
      onChange(value.filter(item => paramIdentity(item.in, item.name) !== key));
    }
  }

  function updateParamAt(index: number, updater: (current: FormApiParamConfig) => FormApiParamConfig) {
    onChange(value.map((item, idx) => idx === index ? updater(item) : item));
  }

  function removeParamAt(index: number) {
    onChange(value.filter((_item, idx) => idx !== index));
  }

  function handleAddCustomParam() {
    const trimmed = customName.trim();

    if (trimmed.length === 0) {
      setCustomError("请输入参数名");
      return;
    }

    const key = paramIdentity(effectiveCustomChannel, trimmed);

    if (selectedKeys.has(key)) {
      setCustomError(`参数 ${effectiveCustomChannel}.${trimmed} 已存在`);
      return;
    }

    setCustomError(null);
    setCustomName("");
    onChange([...value, { in: effectiveCustomChannel, name: trimmed }]);
  }

  function isChannelOpen(channel: DataSourceApiParamLocation): boolean {
    return channel === "params" ? paramsOpen : metaOpen;
  }

  return (
    <>
      {availableParams.length > 0 && (
        <Labeled label="接口声明参数（勾选要开放给设计器的参数）">
          <div css={availableParamGridCss}>
            {availableParams.map(param => {
              const key = paramIdentity(param.in, param.name);
              const checked = selectedKeys.has(key);

              return (
                <div key={key} css={availableParamRowCss}>
                  <div css={availableParamLeftCss}>
                    <Checkbox
                      aria-label={`选择参数 ${param.in}.${param.name}`}
                      checked={checked}
                      onChange={event => toggleAvailableParam(param, event.target.checked)}
                    />

                    <Tag color={param.in === "meta" ? "purple" : "blue"}>{param.in}</Tag>
                    <span css={codeTextCss}>{param.name}</span>
                    {param.title && <Text type="secondary">{param.title}</Text>}
                  </div>

                  <div css={availableParamRightCss}>
                    <Tag>{param.type}</Tag>
                    {param.required && <Tag color="error">必填</Tag>}
                  </div>
                </div>
              );
            })}
          </div>
        </Labeled>
      )}

      {(paramsOpen || metaOpen) && (
        <Labeled label="开放通道（可手动添加任意参数名）">
          <div css={openAddRowCss}>
            {paramsOpen && metaOpen
              ? (
                  <Select<DataSourceApiParamLocation>
                    aria-label="自定义参数通道"
                    style={CHANNEL_STYLE}
                    value={customChannel}
                    options={[
                      { label: "params", value: "params" },
                      { label: "meta", value: "meta" }
                    ]}
                    onChange={setCustomChannel}
                  />
                )
              : <Tag color={effectiveCustomChannel === "meta" ? "purple" : "blue"}>{effectiveCustomChannel}</Tag>}

            <Input
              aria-label="自定义参数名"
              placeholder="输入参数名，如 scene"
              status={customError ? "error" : undefined}
              value={customName}
              onChange={event => {
                setCustomName(event.target.value);

                if (customError) {
                  setCustomError(null);
                }
              }}
              onPressEnter={event => {
                event.preventDefault();
                handleAddCustomParam();
              }}
            />

            <Button
              icon={<Icon component={PlusIcon} />}
              onClick={handleAddCustomParam}
            >
              添加
            </Button>
          </div>

          {customError && <Text type="danger">{customError}</Text>}
        </Labeled>
      )}

      {availableParams.length === 0 && !paramsOpen && !metaOpen && description !== undefined
        && <span css={sectionDescCss}>该接口未声明任何可配置参数。</span>}

      <Labeled label={`已开放参数（${value.length}，按展示顺序）`}>
        {value.length === 0
          ? <span css={sectionDescCss}>尚未开放参数。勾选上方接口声明参数或通过开放通道添加后，可在此设置显示名称、说明与默认值。</span>

          : (
              <div css={availableParamGridCss}>
                {value.map((param, index) => {
                  const key = paramIdentity(param.in, param.name);
                  const schemaParam = schemaByKey.get(key);
                  const isStale = description !== undefined && schemaParam === undefined && !isChannelOpen(param.in);
                  const literalType = inferLiteralType(schemaParam?.type);

                  return (
                    <div key={key} css={selectedParamCardCss}>
                      <div css={selectedParamHeaderCss}>
                        <div css={selectedParamTitleCss}>
                          <span css={selectedParamOrderCss}>{`#${index + 1}`}</span>
                          <Tag color={param.in === "meta" ? "purple" : "blue"}>{param.in}</Tag>
                          <span css={codeTextCss}>{param.name}</span>
                          {schemaParam?.required && <Tag color="error">必填</Tag>}
                          {isStale && <Tag color="warning">已失效（不在当前接口中）</Tag>}
                        </div>

                        <div css={availableParamRightCss}>
                          <Button
                            aria-label={`上移参数 ${param.name}`}
                            disabled={index === 0}
                            icon={<Icon component={ArrowUpIcon} />}
                            size="small"
                            type="text"
                            onClick={() => onChange(moveArrayItem(value, index, index - 1))}
                          />

                          <Button
                            aria-label={`下移参数 ${param.name}`}
                            disabled={index === value.length - 1}
                            icon={<Icon component={ArrowDownIcon} />}
                            size="small"
                            type="text"
                            onClick={() => onChange(moveArrayItem(value, index, index + 1))}
                          />

                          <Button
                            danger
                            aria-label={`移除参数 ${param.name}`}
                            icon={<Icon component={TrashIcon} />}
                            size="small"
                            type="text"
                            onClick={() => removeParamAt(index)}
                          />
                        </div>
                      </div>

                      <Grid columnGap="small" rowGap="small">
                        <Grid.Item span={12}>
                          <Labeled label="显示名称">
                            <Input
                              aria-label={`参数 ${param.name} 显示名称`}
                              placeholder={schemaParam?.title || param.name}
                              value={param.label ?? ""}
                              onChange={event => updateParamAt(index, current => {
                                return { ...current, label: event.target.value };
                              })}
                            />
                          </Labeled>
                        </Grid.Item>

                        <Grid.Item span={12}>
                          <Labeled label="参数说明">
                            <Input
                              aria-label={`参数 ${param.name} 说明`}
                              placeholder="设计器中展示的一行说明（可选）"
                              value={param.description ?? ""}
                              onChange={event => updateParamAt(index, current => {
                                return { ...current, description: event.target.value };
                              })}
                            />
                          </Labeled>
                        </Grid.Item>
                      </Grid>

                      <Stack gap={6}>
                        <div css={selectedParamHeaderCss}>
                          <Text>默认值</Text>

                          {param.defaultValue
                            ? (
                                <Button
                                  size="small"
                                  type="link"
                                  onClick={() => updateParamAt(index, current => {
                                    return { ...current, defaultValue: undefined };
                                  })}
                                >
                                  清除默认值
                                </Button>
                              )
                            : (
                                <Button
                                  icon={<Icon component={PlusIcon} />}
                                  size="small"
                                  type="dashed"
                                  onClick={() => {
                                    const initial: DynamicValue = {
                                      kind: "literal",
                                      value: literalType === "boolean" ? false : ""
                                    };
                                    updateParamAt(index, current => {
                                      return { ...current, defaultValue: initial };
                                    });
                                  }}
                                >
                                  设置默认值
                                </Button>
                              )}
                        </div>

                        {param.defaultValue && (
                          <ContextDynamicValueEditor
                            contextSources={contextSources}
                            literalType={literalType}
                            value={param.defaultValue}
                            onChange={next => updateParamAt(index, current => {
                              return { ...current, defaultValue: next };
                            })}
                          />
                        )}
                      </Stack>
                    </div>
                  );
                })}
              </div>
            )}
      </Labeled>
    </>
  );
}
