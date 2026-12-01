import type { DataSourceApiField, RemoteOptionMapping } from "@vef-framework-react/form-editor";
import type { ReactElement } from "react";

import { Grid, Input, Labeled, Select } from "@vef-framework-react/components";
import { useId } from "react";

import {
  mappingOptionPathCss,
  mappingOptionRowCss,
  sectionDescCss
} from "./styles";

interface MappingFieldSpec {
  key: keyof RemoteOptionMapping;
  label: string;
  placeholder: string;
  emptyPlaceholder?: string;
  notFoundText?: string;
  kind: "scalar" | "array";
}

const MAPPING_FIELDS: readonly MappingFieldSpec[] = [
  {
    key: "labelKey",
    label: "选项文本字段（labelKey）",
    placeholder: "默认 label",
    emptyPlaceholder: "该接口返回结构中无标量字段",
    notFoundText: "返回结构中无标量字段",
    kind: "scalar"
  },
  {
    key: "valueKey",
    label: "选项值字段（valueKey）",
    placeholder: "默认 value",
    emptyPlaceholder: "该接口返回结构中无标量字段",
    notFoundText: "返回结构中无标量字段",
    kind: "scalar"
  },
  {
    key: "disabledKey",
    label: "禁用状态字段（disabledKey）",
    placeholder: "默认 disabled",
    emptyPlaceholder: "该接口返回结构中无标量字段",
    notFoundText: "返回结构中无标量字段",
    kind: "scalar"
  },
  {
    key: "descriptionKey",
    label: "补充说明字段（descriptionKey）",
    placeholder: "默认 description",
    emptyPlaceholder: "该接口返回结构中无标量字段",
    notFoundText: "返回结构中无标量字段",
    kind: "scalar"
  },
  {
    key: "parentKey",
    label: "父级键字段（parentKey，平铺建树）",
    placeholder: "留空不使用平铺建树",
    emptyPlaceholder: "该接口返回结构中无标量字段",
    notFoundText: "返回结构中无标量字段",
    kind: "scalar"
  },
  {
    key: "childrenKey",
    label: "子节点数组字段（childrenKey，嵌套建树）",
    placeholder: "默认 children（如树形接口的 children）",
    emptyPlaceholder: "该接口返回结构中无数组字段",
    notFoundText: "返回结构中无数组字段",
    kind: "array"
  }
];

const SELECT_STYLE = { width: "100%" } as const;

interface MappingKeyFieldProps {
  spec: MappingFieldSpec;
  current: string;
  usePicker: boolean;
  candidates: readonly DataSourceApiField[];
  onChange: (nextValue: string | undefined) => void;
}

function MappingKeyField({
  candidates,
  current,
  onChange,
  spec,
  usePicker
}: MappingKeyFieldProps): ReactElement {
  const inputId = useId();
  const candidatePaths = new Set(candidates.map(field => field.path));
  const isUnknown = usePicker && current.length > 0 && !candidatePaths.has(current);
  const placeholder = usePicker && candidates.length === 0
    ? (spec.emptyPlaceholder ?? spec.placeholder)
    : spec.placeholder;

  return (
    <Labeled htmlFor={inputId} label={spec.label}>
      {usePicker
        ? (
            <Select<string>
              allowClear
              aria-label={spec.label}
              id={inputId}
              notFoundContent={spec.notFoundText}
              placeholder={placeholder}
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
                ...candidates.map(field => {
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
              onChange={onChange}
            />
          )
        : (
            <Input
              allowClear
              aria-label={spec.label}
              id={inputId}
              placeholder={spec.placeholder}
              value={current}
              onChange={event => onChange(event.target.value)}
            />
          )}
    </Labeled>
  );
}

export interface MappingEditorProps {
  resultDeclared: boolean;
  fields: readonly DataSourceApiField[];
  arrayFields: readonly DataSourceApiField[];
  value: RemoteOptionMapping;
  onChange: (next: RemoteOptionMapping) => void;
}

export function MappingEditor({
  arrayFields,
  fields,
  onChange,
  resultDeclared,
  value
}: MappingEditorProps): ReactElement {
  const hasDeclaredStructure = resultDeclared && (fields.length > 0 || arrayFields.length > 0);

  function setKey(key: keyof RemoteOptionMapping, nextValue: string | undefined) {
    onChange({
      ...value,
      [key]: nextValue ?? ""
    });
  }

  return (
    <>
      <span css={sectionDescCss}>
        {hasDeclaredStructure
          ? "从接口推导出的标量与数组字段中选择选项映射键；留空表示沿用设计器默认键名。"
          : "接口未声明返回结构或返回开放对象，可自由填写字段路径；留空表示沿用默认键名。"}
      </span>

      <Grid columnGap="small" rowGap="small">
        {MAPPING_FIELDS.map(spec => (
          <Grid.Item key={spec.key} span={12}>
            <MappingKeyField
              candidates={spec.kind === "array" ? arrayFields : fields}
              current={value[spec.key] ?? ""}
              spec={spec}
              usePicker={hasDeclaredStructure}
              onChange={next => setKey(spec.key, next)}
            />
          </Grid.Item>
        ))}
      </Grid>
    </>
  );
}
