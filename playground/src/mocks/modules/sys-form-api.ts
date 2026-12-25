import type { PaginationResult } from "@vef-framework-react/core";
import type {
  DescribeFormApiOperationParams,
  FormApiCandidate,
  FormApiCandidateSearch,
  FormApiCreateResult,
  FormApiEntry,
  FormApiOperationDescription,
  FormApiParamConfig,
  FormApiSaveParams,
  FormApiSearch,
  FormApiStatus,
  FormApiToggleEnabledParams
} from "@vef-framework-react/form-api";
import type { DataSourceApi } from "@vef-framework-react/form-editor";

import { normalizeOptionMapping } from "@vef-framework-react/form-editor";

import { defineMock, MockBusinessError } from "../define-mock";
import { MOCK_USER } from "../helpers/audit";

/**
 * The reference paths the backend accepts as a parameter default (Go
 * `internal/formapi`): a form-independent root and at least one segment.
 */
const CONTEXT_PATH_PATTERN = /^\$(?:user|applicant|globals|node)(?:\.[^.\s]+)+$/;

interface StoredFormApiEntry {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  resource: string;
  action: string;
  version: string;
  label: string;
  description?: string;
  groupName?: string;
  sortOrder: number;
  mapping?: FormApiEntry["mapping"];
  params?: FormApiParamConfig[];
  isEnabled: boolean;
}

const OPERATIONS: FormApiOperationDescription[] = [
  {
    resource: "sys/user",
    action: "find_options",
    version: "v1",
    kind: "rpc",
    readOnly: true,
    permission: "sys.user.query",
    params: [],
    meta: [
      {
        in: "meta",
        name: "keyword",
        title: "关键字",
        required: false,
        type: "string"
      }
    ],
    fields: [
      { path: "label", label: "姓名" },
      { path: "value", label: "用户 ID" },
      { path: "description", label: "说明" }
    ],
    arrayFields: [],
    resultDeclared: true
  },
  {
    resource: "sys/role",
    action: "find_options",
    version: "v1",
    kind: "rpc",
    readOnly: true,
    permission: "sys.role.query",
    params: [],
    meta: [
      {
        in: "meta",
        name: "keyword",
        title: "关键字",
        required: false,
        type: "string"
      }
    ],
    fields: [
      { path: "label", label: "角色名称" },
      { path: "value", label: "角色 ID" },
      { path: "description", label: "备注" }
    ],
    arrayFields: [],
    resultDeclared: true
  },
  {
    resource: "md/department",
    action: "find_tree_options",
    version: "v1",
    kind: "rpc",
    readOnly: true,
    permission: "md.department.query",
    params: [],
    meta: [
      {
        in: "meta",
        name: "orgId",
        title: "所属组织",
        required: false,
        type: "string"
      }
    ],
    fields: [
      { path: "label", label: "部门名称" },
      { path: "value", label: "部门 ID" },
      { path: "description", label: "说明" },
      { path: "disabled", label: "是否停用" }
    ],
    arrayFields: [{ path: "children", label: "下级部门" }],
    resultDeclared: true
  },
  {
    resource: "md/department",
    action: "find_flat_options",
    version: "v1",
    kind: "rpc",
    readOnly: true,
    permission: "md.department.query",
    params: [
      {
        in: "params",
        name: "orgId",
        title: "所属组织",
        required: false,
        type: "string"
      }
    ],
    meta: [],
    fields: [
      { path: "id", label: "部门 ID" },
      { path: "parentId", label: "上级部门 ID" },
      { path: "name", label: "部门名称" },
      { path: "inactive", label: "是否停用" },
      { path: "remark", label: "备注" }
    ],
    arrayFields: [],
    resultDeclared: true
  },
  {
    resource: "md/staff",
    action: "find_options",
    version: "v1",
    kind: "rpc",
    readOnly: true,
    permission: "md.staff.query",
    params: [],
    meta: [
      {
        in: "meta",
        name: "keyword",
        title: "关键字",
        required: false,
        type: "string"
      }
    ],
    fields: [
      { path: "label", label: "姓名" },
      { path: "value", label: "职员 ID" }
    ],
    arrayFields: [],
    resultDeclared: true
  },
  {
    resource: "md/staff",
    action: "lookup",
    version: "v1",
    kind: "rpc",
    readOnly: true,
    permission: "md.staff.query",
    params: [
      {
        in: "params",
        name: "keyword",
        title: "关键字",
        required: true,
        type: "string"
      }
    ],
    meta: [],
    fields: [
      { path: "number", label: "工号" },
      { path: "name", label: "姓名" },
      { path: "gender", label: "性别" },
      { path: "genderName", label: "性别名称" },
      { path: "phoneNumber", label: "手机号" },
      { path: "email", label: "邮箱" },
      { path: "birthDate", label: "出生日期" },
      { path: "status", label: "在职状态" },
      { path: "statusName", label: "状态名称" }
    ],
    arrayFields: [],
    resultDeclared: true
  },
  {
    resource: "md/staff",
    action: "create",
    version: "v1",
    kind: "rpc",
    readOnly: false,
    permission: "md.staff.manage",
    params: [
      {
        in: "params",
        name: "name",
        title: "姓名",
        required: true,
        type: "string"
      }
    ],
    meta: [],
    fields: [],
    arrayFields: [],
    resultDeclared: false
  },
  {
    resource: "md/organization",
    action: "find_options",
    version: "v1",
    kind: "rpc",
    readOnly: true,
    permission: "md.organization.query",
    params: [],
    meta: [
      {
        in: "meta",
        name: "keyword",
        title: "关键字",
        required: false,
        type: "string"
      },
      {
        in: "meta",
        name: "size",
        title: "每页条数",
        required: false,
        type: "integer"
      }
    ],
    fields: [
      { path: "label", label: "组织名称" },
      { path: "value", label: "组织 ID" }
    ],
    arrayFields: [],
    resultDeclared: true
  },
  {
    resource: "md/district",
    action: "find_options",
    version: "v1",
    kind: "rpc",
    readOnly: true,
    permission: "md.district.query",
    params: [
      {
        in: "params",
        name: "parentCode",
        title: "上级区划编码",
        required: false,
        type: "string"
      }
    ],
    meta: [
      {
        in: "meta",
        name: "keyword",
        title: "关键字",
        required: false,
        type: "string"
      }
    ],
    fields: [
      { path: "label", label: "区划名称" },
      { path: "value", label: "区划编码" }
    ],
    arrayFields: [{ path: "children", label: "下级区划" }],
    resultDeclared: true
  },
  {
    resource: "sys/custom",
    action: "raw_query",
    version: "v1",
    kind: "rpc",
    readOnly: true,
    permission: "sys.custom.query",
    params: [],
    meta: [],
    paramsOpen: true,
    fields: [],
    arrayFields: [],
    resultDeclared: false
  }
];

function opKey(resource: string, action: string, version = "v1"): string {
  return `${resource}::${action}::${version || "v1"}`;
}

const OPERATION_MAP = new Map(OPERATIONS.map(op => [opKey(op.resource, op.action, op.version), op]));

let nextId = 100;
const NOW = "2026-12-01 09:00:00";

const store: StoredFormApiEntry[] = [
  {
    id: "form-api-1",
    createdAt: NOW,
    createdBy: MOCK_USER.name,
    updatedAt: NOW,
    updatedBy: MOCK_USER.name,
    resource: "sys/user",
    action: "find_options",
    version: "v1",
    label: "用户列表",
    description: "系统用户，按姓名显示",
    groupName: "系统",
    sortOrder: 10,
    isEnabled: true
  },
  {
    id: "form-api-2",
    createdAt: NOW,
    createdBy: MOCK_USER.name,
    updatedAt: NOW,
    updatedBy: MOCK_USER.name,
    resource: "md/department",
    action: "find_tree_options",
    version: "v1",
    label: "部门树（嵌套）",
    description: "按嵌套 children 返回部门树，含描述与停用项",
    groupName: "主数据",
    sortOrder: 10,
    mapping: { childrenKey: "children" },
    isEnabled: true
  },
  {
    id: "form-api-3",
    createdAt: NOW,
    createdBy: MOCK_USER.name,
    updatedAt: NOW,
    updatedBy: MOCK_USER.name,
    resource: "md/department",
    action: "find_flat_options",
    version: "v1",
    label: "部门列表（平铺建树）",
    description: "返回平铺部门列表，按 parentId 建树",
    groupName: "主数据",
    sortOrder: 20,
    mapping: {
      labelKey: "name",
      valueKey: "id",
      parentKey: "parentId",
      disabledKey: "inactive",
      descriptionKey: "remark"
    },
    params: [
      {
        in: "params",
        name: "orgId",
        label: "所属组织"
      },
      {
        in: "meta",
        name: "legacyFlag",
        label: "已移除参数"
      }
    ],
    isEnabled: true
  },
  {
    id: "form-api-4",
    createdAt: NOW,
    createdBy: MOCK_USER.name,
    updatedAt: NOW,
    updatedBy: MOCK_USER.name,
    resource: "md/staff",
    action: "find_options",
    version: "v1",
    label: "职员列表",
    description: "主数据职员，可按关键字过滤",
    groupName: "主数据",
    sortOrder: 30,
    params: [
      {
        in: "meta",
        name: "keyword",
        label: "关键字",
        description: "匹配工号、姓名、电话或邮箱"
      }
    ],
    isEnabled: true
  },
  {
    id: "form-api-5",
    createdAt: NOW,
    createdBy: MOCK_USER.name,
    updatedAt: NOW,
    updatedBy: MOCK_USER.name,
    resource: "md/staff",
    action: "lookup",
    version: "v1",
    label: "职员查询",
    description: "按工号、姓名、电话或邮箱查询职员明细记录（输入 ERROR 可模拟失败）",
    groupName: "主数据",
    sortOrder: 40,
    params: [
      {
        in: "params",
        name: "keyword",
        label: "关键字",
        description: "支持精确工号（如 S010001）或前缀模糊查询（如 S0100）"
      }
    ],
    isEnabled: true
  },
  {
    id: "form-api-6",
    createdAt: NOW,
    createdBy: MOCK_USER.name,
    updatedAt: NOW,
    updatedBy: MOCK_USER.name,
    resource: "legacy/archive",
    action: "find_all",
    version: "v1",
    label: "历史归档查询（已下线）",
    description: "用于演示接口缺失状态",
    groupName: "异常示例",
    sortOrder: 90,
    isEnabled: true
  },
  {
    id: "form-api-7",
    createdAt: NOW,
    createdBy: MOCK_USER.name,
    updatedAt: NOW,
    updatedBy: MOCK_USER.name,
    resource: "md/staff",
    action: "create",
    version: "v1",
    label: "职员新增（非只读示例）",
    description: "用于演示接口取消只读声明后的漂移状态",
    groupName: "异常示例",
    sortOrder: 95,
    isEnabled: false
  }
];

function evaluateEntry(entry: StoredFormApiEntry): {
  status: FormApiStatus;
  op?: FormApiOperationDescription;
} {
  const op = OPERATION_MAP.get(opKey(entry.resource, entry.action, entry.version));

  if (!op) {
    return { status: "operation_missing" };
  }

  if (op.kind !== "rpc" || !op.readOnly) {
    return { status: "not_read_only", op };
  }

  const params = entry.params ?? [];

  for (const param of params) {
    const isOpen = (param.in === "params" ? op.paramsOpen : op.metaOpen) === true;
    const channelList = param.in === "params" ? op.params : op.meta;
    const exists = channelList.some(item => item.name === param.name);

    if (!exists && !isOpen) {
      return { status: "params_stale", op };
    }
  }

  return { status: "ok", op };
}

function enrichEntry(entry: StoredFormApiEntry): FormApiEntry {
  const { op, status } = evaluateEntry(entry);

  return {
    ...entry,
    status,
    permission: op?.permission
  };
}

function compareEntries(a: StoredFormApiEntry, b: StoredFormApiEntry): number {
  const groupCmp = (a.groupName ?? "").localeCompare(b.groupName ?? "");

  if (groupCmp !== 0) {
    return groupCmp;
  }

  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }

  return a.label.localeCompare(b.label);
}

function validateSave(body: FormApiSaveParams, excludeId?: string): FormApiOperationDescription {
  const label = body.label.trim();

  if (label.length === 0) {
    throw new MockBusinessError(2904, "接口显示名称不能为空");
  }

  const version = body.version?.trim() || "v1";
  const op = OPERATION_MAP.get(opKey(body.resource.trim(), body.action.trim(), version));

  if (!op) {
    throw new MockBusinessError(2900, "接口不存在");
  }

  if (op.kind !== "rpc") {
    throw new MockBusinessError(2901, "表单接口目录仅支持 RPC 接口");
  }

  if (!op.readOnly) {
    throw new MockBusinessError(2902, "接口未声明只读，不能加入表单接口目录");
  }

  const dup = store.some(
    row => row.id !== excludeId && opKey(row.resource, row.action, row.version) === opKey(op.resource, op.action, op.version)
  );

  if (dup) {
    throw new MockBusinessError(2903, "该接口已存在于表单接口目录中");
  }

  const seen = new Set<string>();
  const bodyParams = body.params ?? [];

  for (const param of bodyParams) {
    if (param.in !== "params" && param.in !== "meta") {
      throw new MockBusinessError(2905, `参数通道无效：${String(param.in)}`);
    }

    const name = param.name.trim();

    if (name.length === 0) {
      throw new MockBusinessError(2906, "参数名称不能为空");
    }

    const key = `${param.in}:${name}`;

    if (seen.has(key)) {
      throw new MockBusinessError(2908, `参数 ${param.in}.${name} 重复`);
    }

    seen.add(key);

    const isOpen = (param.in === "params" ? op.paramsOpen : op.metaOpen) === true;
    const channelList = param.in === "params" ? op.params : op.meta;

    if (!isOpen && channelList.every(item => item.name !== name)) {
      throw new MockBusinessError(2907, `参数 ${param.in}.${name} 不存在于接口描述中`);
    }

    if (param.defaultValue) {
      const dv = param.defaultValue;

      if (dv.kind === "reference" && !CONTEXT_PATH_PATTERN.test(dv.path)) {
        throw new MockBusinessError(2909, `参数 ${name} 的默认引用路径无效：${dv.path}`);
      }

      if (dv.kind === "expression" && dv.source.trim().length === 0) {
        throw new MockBusinessError(2909, `参数 ${name} 的默认表达式不能为空`);
      }
    }
  }

  const mapping = normalizeOptionMapping(body.mapping ?? undefined);

  if (mapping && op.resultDeclared && (op.fields.length > 0 || op.arrayFields.length > 0)) {
    const fieldPaths = new Set(op.fields.map(field => field.path));
    const arrayPaths = new Set(op.arrayFields.map(field => field.path));
    const scalarKeys = ["labelKey", "valueKey", "disabledKey", "descriptionKey", "parentKey"] as const;

    for (const key of scalarKeys) {
      const target = mapping[key];

      if (target && !fieldPaths.has(target)) {
        throw new MockBusinessError(2910, `选项映射 ${key} 指定的字段 ${target} 不存在于返回记录中`);
      }
    }

    if (mapping.childrenKey && !arrayPaths.has(mapping.childrenKey)) {
      throw new MockBusinessError(2910, `选项映射 childrenKey 指定的字段 ${mapping.childrenKey} 不存在于返回数组字段中`);
    }
  }

  return op;
}

defineMock<Record<string, never>, PaginationResult<FormApiEntry>>(
  "sys/form_api",
  "find_page",
  ({ meta }) => {
    const query = (meta ?? {}) as FormApiSearch & { page?: number; size?: number };
    let items = store.toSorted(compareEntries);

    if (query.keyword) {
      const needle = query.keyword.trim().toLowerCase();
      items = items.filter(item => item.label.toLowerCase().includes(needle)
        || item.resource.toLowerCase().includes(needle)
        || item.action.toLowerCase().includes(needle));
    }

    if (query.groupName) {
      const group = query.groupName.trim();
      items = items.filter(item => (item.groupName ?? "") === group);
    }

    if (query.isEnabled !== undefined) {
      items = items.filter(item => item.isEnabled === query.isEnabled);
    }

    const page = Math.max(1, query.page ?? 1);
    const size = Math.max(1, query.size ?? 15);
    const start = (page - 1) * size;

    return {
      total: items.length,
      items: items.slice(start, start + size).map(item => enrichEntry(item))
    };
  }
);

defineMock<FormApiSaveParams, FormApiCreateResult>(
  "sys/form_api",
  "create",
  ({ params }) => {
    const op = validateSave(params);
    const id = `form-api-${++nextId}`;
    const timestamp = new Date().toISOString().replace("T", " ").slice(0, 19);

    store.push({
      id,
      createdAt: timestamp,
      createdBy: MOCK_USER.name,
      updatedAt: timestamp,
      updatedBy: MOCK_USER.name,
      resource: op.resource,
      action: op.action,
      version: op.version,
      label: params.label.trim(),
      description: params.description?.trim() || undefined,
      groupName: params.groupName?.trim() || undefined,
      sortOrder: params.sortOrder ?? 0,
      mapping: normalizeOptionMapping(params.mapping ?? undefined),
      params: params.params && params.params.length > 0 ? params.params : undefined,
      isEnabled: params.isEnabled ?? true
    });

    return { id };
  }
);

defineMock<FormApiSaveParams, null>(
  "sys/form_api",
  "update",
  ({ params }) => {
    const index = store.findIndex(item => item.id === params.id);

    if (index === -1) {
      throw new MockBusinessError(2001, "记录不存在");
    }

    const op = validateSave(params, params.id);
    const existing = store[index]!;
    const timestamp = new Date().toISOString().replace("T", " ").slice(0, 19);

    store[index] = {
      ...existing,
      updatedAt: timestamp,
      updatedBy: MOCK_USER.name,
      resource: op.resource,
      action: op.action,
      version: op.version,
      label: params.label.trim(),
      description: params.description?.trim() || undefined,
      groupName: params.groupName?.trim() || undefined,
      sortOrder: params.sortOrder ?? 0,
      mapping: normalizeOptionMapping(params.mapping ?? undefined),
      params: params.params && params.params.length > 0 ? params.params : undefined,
      isEnabled: params.isEnabled ?? existing.isEnabled
    };

    return null;
  }
);

defineMock<FormApiToggleEnabledParams, null>(
  "sys/form_api",
  "toggle_enabled",
  ({ params }) => {
    const index = store.findIndex(item => item.id === params.id);

    if (index === -1) {
      throw new MockBusinessError(2001, "记录不存在");
    }

    const existing = store[index]!;

    if (params.isEnabled) {
      const { op, status } = evaluateEntry(existing);

      if (status === "operation_missing" || status === "not_read_only") {
        if (!op) {
          throw new MockBusinessError(2900, "接口不存在");
        }

        if (op.kind !== "rpc") {
          throw new MockBusinessError(2901, "表单接口目录仅支持 RPC 接口");
        }

        throw new MockBusinessError(2902, "接口未声明只读，不能加入表单接口目录");
      }
    }

    const timestamp = new Date().toISOString().replace("T", " ").slice(0, 19);

    store[index] = {
      ...existing,
      updatedAt: timestamp,
      updatedBy: MOCK_USER.name,
      isEnabled: params.isEnabled
    };

    return null;
  }
);

defineMock<{ id: string }, null>(
  "sys/form_api",
  "delete",
  ({ params }) => {
    const index = store.findIndex(item => item.id === params.id);

    if (index !== -1) {
      store.splice(index, 1);
    }

    return null;
  }
);

defineMock<Record<string, never>, PaginationResult<FormApiCandidate>>(
  "sys/form_api",
  "find_candidates",
  ({ meta }) => {
    const query = (meta ?? {}) as FormApiCandidateSearch;
    const registered = new Set(store.map(row => opKey(row.resource, row.action, row.version)));
    const needle = (query.keyword ?? "").trim().toLowerCase();

    const candidates: FormApiCandidate[] = OPERATIONS
      .filter(op => op.kind === "rpc" && op.readOnly)
      .filter(op => !registered.has(opKey(op.resource, op.action, op.version)))
      .filter(op => needle.length === 0
        || op.resource.toLowerCase().includes(needle)
        || op.action.toLowerCase().includes(needle)
        || `${op.resource}.${op.action}`.toLowerCase().includes(needle))
      .map(op => {
        return {
          resource: op.resource,
          action: op.action,
          version: op.version,
          permission: op.permission,
          resultDeclared: op.resultDeclared
        };
      });

    const page = Math.max(1, query.page ?? 1);
    const size = Math.max(1, query.size ?? 15);
    const start = (page - 1) * size;

    return {
      total: candidates.length,
      items: candidates.slice(start, start + size)
    };
  }
);

defineMock<DescribeFormApiOperationParams, FormApiOperationDescription>(
  "sys/form_api",
  "describe_operation",
  ({ params }) => {
    const op = OPERATION_MAP.get(opKey(params.resource.trim(), params.action.trim(), params.version));

    if (!op) {
      throw new MockBusinessError(2900, "接口不存在");
    }

    return op;
  }
);

defineMock<Record<string, never>, DataSourceApi[]>(
  "sys/form_api",
  "find_catalog",
  () => store
    .filter(entry => entry.isEnabled)
    .toSorted(compareEntries)
    .flatMap(entry => {
      const op = OPERATION_MAP.get(opKey(entry.resource, entry.action, entry.version));

      if (!op || op.kind !== "rpc" || !op.readOnly) {
        return [];
      }

      const params = (entry.params ?? []).flatMap(cfg => {
        const isOpen = (cfg.in === "params" ? op.paramsOpen : op.metaOpen) === true;
        const channelList = cfg.in === "params" ? op.params : op.meta;
        const schema = channelList.find(item => item.name === cfg.name);

        if (!schema && !isOpen) {
          return [];
        }

        return [
          {
            in: cfg.in,
            name: cfg.name,
            label: cfg.label?.trim() || schema?.title || cfg.name,
            ...cfg.description && { description: cfg.description },
            ...schema?.required && { required: true },
            ...cfg.defaultValue && { defaultValue: cfg.defaultValue }
          }
        ];
      });

      const item: DataSourceApi = {
        label: entry.label,
        ...entry.description && { description: entry.description },
        ...entry.groupName && { group: entry.groupName },
        resource: entry.resource,
        action: entry.action,
        version: entry.version || "v1",
        ...entry.mapping && { mapping: entry.mapping },
        ...(params.length > 0) && { params },
        ...op.resultDeclared && op.fields.length > 0 && { fields: op.fields }
      };

      return [item];
    })
);
