import type { DataSourceApiParamLocation, RemoteOptionMapping } from "@vef-framework-react/form-editor";

import type { FormApiEntry, FormApiParamConfig, FormApiSaveParams } from "../../types";

import { isValidContextReferencePath, normalizeOptionMapping } from "@vef-framework-react/form-editor";

export interface FormApiEndpoint {
  resource: string;
  action: string;
  version: string;
}

export interface FormApiFormValues {
  id?: string;
  endpoint: FormApiEndpoint | null;
  label: string | null;
  description: string | null;
  groupName: string | null;
  sortOrder: number | null;
  isEnabled: boolean;
  mapping: RemoteOptionMapping;
  params: FormApiParamConfig[];
}

export function createEmptyFormValues(): FormApiFormValues {
  return {
    endpoint: null,
    label: "",
    description: "",
    groupName: "",
    sortOrder: 0,
    isEnabled: true,
    mapping: {},
    params: []
  };
}

export function entryToFormValues(entry: FormApiEntry): FormApiFormValues {
  return {
    id: entry.id,
    endpoint: {
      resource: entry.resource,
      action: entry.action,
      version: entry.version || "v1"
    },
    label: entry.label,
    description: entry.description ?? "",
    groupName: entry.groupName ?? "",
    sortOrder: entry.sortOrder,
    isEnabled: entry.isEnabled,
    mapping: entry.mapping ? { ...entry.mapping } : {},
    params: (entry.params ?? []).map(param => {
      return {
        ...param,
        defaultValue: param.defaultValue ? { ...param.defaultValue } : undefined
      };
    })
  };
}

export function entryToSaveParams(entry: FormApiEntry, overrides?: Partial<FormApiSaveParams>): FormApiSaveParams {
  return {
    id: entry.id,
    resource: entry.resource,
    action: entry.action,
    version: entry.version || "v1",
    label: entry.label,
    description: entry.description ?? "",
    groupName: entry.groupName ?? "",
    sortOrder: entry.sortOrder,
    mapping: normalizeOptionMapping(entry.mapping) ?? null,
    params: entry.params ?? [],
    isEnabled: entry.isEnabled,
    ...overrides
  };
}

export function formValuesToSaveParams(values: FormApiFormValues): FormApiSaveParams {
  const { endpoint } = values;
  const normalizedMapping = normalizeOptionMapping(values.mapping);

  return {
    ...values.id !== undefined && { id: values.id },
    resource: (endpoint?.resource ?? "").trim(),
    action: (endpoint?.action ?? "").trim(),
    version: (endpoint?.version ?? "").trim() || "v1",
    label: (values.label ?? "").trim(),
    description: (values.description ?? "").trim(),
    groupName: (values.groupName ?? "").trim(),
    sortOrder: typeof values.sortOrder === "number" && Number.isFinite(values.sortOrder) ? values.sortOrder : 0,
    mapping: normalizedMapping ?? null,
    params: values.params.map(param => {
      const label = param.label?.trim();
      const description = param.description?.trim();

      return {
        in: param.in,
        name: param.name.trim(),
        ...label && { label },
        ...description && { description },
        ...param.defaultValue && { defaultValue: param.defaultValue }
      };
    }),
    isEnabled: values.isEnabled
  };
}

export function validateEndpoint({ value }: { value: FormApiEndpoint | null }): string | undefined {
  if (!value || value.resource.trim().length === 0 || value.action.trim().length === 0) {
    return "请先选择一个候选接口";
  }

  return undefined;
}

export function validateLabel({ value }: { value: string | null }): string | undefined {
  if ((value ?? "").trim().length === 0) {
    return "请输入接口显示名称";
  }

  return undefined;
}

export function validateParams({ value }: { value: FormApiParamConfig[] }): string | undefined {
  for (const param of value) {
    const dv = param.defaultValue;

    if (!dv) {
      continue;
    }

    if (dv.kind === "reference" && !isValidContextReferencePath(dv.path.trim())) {
      return `参数 ${param.name} 的默认引用路径无效，请使用 $user / $applicant / $globals / $node 开头的属性路径`;
    }

    if (dv.kind === "expression" && dv.source.trim().length === 0) {
      return `参数 ${param.name} 的默认表达式不能为空`;
    }
  }

  return undefined;
}

export function paramIdentity(inChannel: DataSourceApiParamLocation, name: string): string {
  return `${inChannel}:${name}`;
}

export function formatEndpoint(resource: string, action: string): string {
  return `${resource}.${action}`;
}

export function inferLiteralType(schemaType: string | undefined): "string" | "number" | "boolean" {
  if (schemaType === "integer" || schemaType === "number") {
    return "number";
  }

  if (schemaType === "boolean") {
    return "boolean";
  }

  return "string";
}

export function moveArrayItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return [...items];
  }

  const next = [...items];
  const [moved] = next.splice(from, 1);

  if (moved !== undefined) {
    next.splice(to, 0, moved);
  }

  return next;
}
