import type {
  DataSourceApiParamLocation,
  FormApiEntry,
  FormApiParamConfig,
  FormApiSaveParams,
  RemoteOptionMapping
} from "../../types";

import { isValidContextReferencePath, normalizeOptionMapping } from "@vef-framework-react/form-editor";

export interface FormApiDraft {
  id?: string;
  resource: string;
  action: string;
  version: string;
  label: string;
  description: string;
  groupName: string;
  sortOrder: number;
  isEnabled: boolean;
  mapping: RemoteOptionMapping;
  params: FormApiParamConfig[];
}

export function createEmptyDraft(): FormApiDraft {
  return {
    resource: "",
    action: "",
    version: "v1",
    label: "",
    description: "",
    groupName: "",
    sortOrder: 0,
    isEnabled: true,
    mapping: {},
    params: []
  };
}

export function entryToDraft(entry: FormApiEntry): FormApiDraft {
  return {
    id: entry.id,
    resource: entry.resource,
    action: entry.action,
    version: entry.version || "v1",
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

export function draftToSaveParams(draft: FormApiDraft): FormApiSaveParams {
  const normalizedMapping = normalizeOptionMapping(draft.mapping);

  return {
    ...draft.id !== undefined && { id: draft.id },
    resource: draft.resource.trim(),
    action: draft.action.trim(),
    version: draft.version.trim() || "v1",
    label: draft.label.trim(),
    description: draft.description.trim(),
    groupName: draft.groupName.trim(),
    sortOrder: Number.isFinite(draft.sortOrder) ? draft.sortOrder : 0,
    mapping: normalizedMapping ?? null,
    params: draft.params.map(param => {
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
    isEnabled: draft.isEnabled
  };
}

/**
 * Client-side pre-flight validation before hitting `sys/form_api.create` / `update`.
 * Mirrors the core backend rules so obvious input omissions surface immediately.
 */
export function validateDraft(draft: FormApiDraft): string | null {
  if (draft.resource.trim().length === 0 || draft.action.trim().length === 0) {
    return "请先选择一个候选接口";
  }

  if (draft.label.trim().length === 0) {
    return "请输入接口显示名称";
  }

  for (const param of draft.params) {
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

  return null;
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
