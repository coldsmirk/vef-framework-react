import type { ReactElement } from "react";

import type { DataSourceApiField, RemoteOptionMapping } from "../../types";

import { Input, Select } from "@vef-framework-react/components";

import {
  fieldBlockCss,
  fieldLabelCss,
  formGridCss,
  mappingOptionPathCss,
  mappingOptionRowCss,
  sectionDescCss
} from "./styles";

interface ScalarMappingFieldSpec {
  key: keyof Omit<RemoteOptionMapping, "childrenKey">;
  label: string;
  placeholder: string;
}

const SCALAR_MAPPING_FIELDS: readonly ScalarMappingFieldSpec[] = [
  {
    key: "labelKey",
    label: "选项文本字段（labelKey）",
    placeholder: "默认 label"
  },
  {
    key: "valueKey",
    label: "选项值字段（valueKey）",
    placeholder: "默认 value"
  },
  {
    key: "disabledKey",
    label: "禁用状态字段（disabledKey）",
    placeholder: "默认 disabled"
  },
  {
    key: "descriptionKey",
    label: "补充说明字段（descriptionKey）",
    placeholder: "默认 description"
  },
  {
    key: "parentKey",
    label: "父级键字段（parentKey，平铺建树）",
    placeholder: "留空不使用平铺建树"
  }
];

const SELECT_STYLE = { width: "100%" } as const;

export interface MappingEditorProps {
  resultDeclared: boolean;
  fields: readonly DataSourceApiField[];
  value: RemoteOptionMapping;
  onChange: (next: RemoteOptionMapping) => void;
}

export function MappingEditor({
  fields,
  onChange,
  resultDeclared,
  value
}: MappingEditorProps): ReactElement {
  const pickFromFields = resultDeclared && fields.length > 0;
  const fieldPaths = new Set(fields.map(field => field.path));

  function setKey(key: keyof RemoteOptionMapping, nextValue: string | undefined) {
    onChange({
      ...value,
      [key]: nextValue ?? ""
    });
  }

  return (
    <>
      <span css={sectionDescCss}>
        {pickFromFields
          ? "从接口推导出的记录字段中选择选项映射键；留空表示沿用设计器默认键名。"
          : "接口未声明返回结构或无标量字段，可自由填写字段路径；留空表示沿用默认键名。"}
      </span>

      <div css={formGridCss}>
        {SCALAR_MAPPING_FIELDS.map(spec => {
          const current = value[spec.key] ?? "";
          const isUnknown = pickFromFields && current.length > 0 && !fieldPaths.has(current);

          return (
            <div key={spec.key} css={fieldBlockCss}>
              <span css={fieldLabelCss}>{spec.label}</span>

              {pickFromFields
                ? (
                    <Select<string>
                      allowClear
                      aria-label={spec.label}
                      placeholder={spec.placeholder}
                      showSearch={{ optionFilterProp: ["title"] }}
                      status={isUnknown ? "warning" : undefined}
                      style={SELECT_STYLE}
                      value={current.length > 0 ? current : undefined}
                      optionRender={option => {
                        const path = String(option.value ?? "");

                        return (
                          <span css={mappingOptionRowCss}>
                            <span>{option.label}</span>
                            <span css={mappingOptionPathCss}>{path}</span>
                          </span>
                        );
                      }}
                      options={[
                        ...fields.map(field => {
                          return {
                            value: field.path,
                            label: field.label,
                            title: `${field.label} ${field.path}`
                          };
                        }),
                        ...isUnknown
                          ? [
                              {
                                value: current,
                                label: `${current}（未在返回字段中）`,
                                title: current
                              }
                            ]
                          : []
                      ]}
                      onChange={next => setKey(spec.key, next)}
                    />
                  )
                : (
                    <Input
                      allowClear
                      aria-label={spec.label}
                      placeholder={spec.placeholder}
                      value={current}
                      onChange={event => setKey(spec.key, event.target.value)}
                    />
                  )}
            </div>
          );
        })}

        <div css={fieldBlockCss}>
          <span css={fieldLabelCss}>子节点数组字段（childrenKey，嵌套建树）</span>

          <Input
            allowClear
            aria-label="子节点数组字段（childrenKey，嵌套建树）"
            placeholder="默认 children（如树形接口的 children）"
            value={value.childrenKey ?? ""}
            onChange={event => setKey("childrenKey", event.target.value)}
          />
        </div>
      </div>
    </>
  );
}
