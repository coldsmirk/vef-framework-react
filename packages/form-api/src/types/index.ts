import type {
  DataSourceApiField,
  DataSourceApiParamLocation,
  DynamicValue,
  RemoteOptionMapping
} from "@vef-framework-react/form-editor";

/**
 * Live drift status computed by the backend for each persisted `sys_form_api`
 * row against the running API descriptor catalog.
 */
export type FormApiStatus
  = | "ok"
    | "operation_missing"
    | "not_read_only"
    | "params_stale";

/**
 * One administrator-selected parameter exposed to form designers on a
 * `sys_form_api` entry.
 */
export interface FormApiParamConfig {
  /**
   * Request channel carrying the parameter (`"params"` or `"meta"`).
   */
  in: DataSourceApiParamLocation;
  /**
   * Parameter property name within its channel.
   */
  name: string;
  /**
   * Optional display label overriding the schema title and raw property name.
   */
  label?: string;
  /**
   * Optional one-line explanation shown to designers.
   */
  description?: string;
  /**
   * Optional default value bound into the form request when picked.
   */
  defaultValue?: DynamicValue;
}

/**
 * One row returned by `sys/form_api.find_page`, pairing persisted selection
 * fields with live drift status and operation permission.
 */
export interface FormApiEntry {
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
  mapping?: RemoteOptionMapping;
  params?: FormApiParamConfig[];
  isEnabled: boolean;
  status: FormApiStatus;
  permission?: string;
}

/**
 * Filter criteria sent in `meta` to `sys/form_api.find_page`.
 */
export interface FormApiSearch {
  keyword?: string;
  groupName?: string;
  isEnabled?: boolean;
}

/**
 * Input payload sent in `params` to `sys/form_api.create` and `sys/form_api.update`.
 */
export interface FormApiSaveParams {
  id?: string;
  resource: string;
  action: string;
  version?: string;
  label: string;
  description?: string;
  groupName?: string;
  sortOrder: number;
  mapping?: RemoteOptionMapping | null;
  params?: FormApiParamConfig[];
  isEnabled?: boolean;
}

/**
 * Result returned by `sys/form_api.create`.
 */
export interface FormApiCreateResult {
  id: string;
}

/**
 * Uncataloged read-only RPC operation returned by `sys/form_api.find_candidates`.
 */
export interface FormApiCandidate {
  resource: string;
  action: string;
  version: string;
  permission?: string;
  resultDeclared: boolean;
}

/**
 * Search and pagination metadata sent to `sys/form_api.find_candidates`.
 */
export interface FormApiCandidateSearch {
  keyword?: string;
  page?: number;
  size?: number;
}

/**
 * Parameter property derived from an operation's `params` or `meta` JSON Schema.
 */
export interface FormApiOperationParam {
  in: DataSourceApiParamLocation;
  name: string;
  title?: string;
  required: boolean;
  type: string;
}

/**
 * Live operation facts returned by `sys/form_api.describe_operation`.
 */
export interface FormApiOperationDescription {
  resource: string;
  action: string;
  version: string;
  kind: "rpc" | "rest";
  readOnly: boolean;
  permission?: string;
  params: FormApiOperationParam[];
  meta: FormApiOperationParam[];
  paramsOpen?: boolean;
  metaOpen?: boolean;
  fields: DataSourceApiField[];
  resultDeclared: boolean;
}

/**
 * Identifier sent in `params` to `sys/form_api.describe_operation`.
 */
export interface DescribeFormApiOperationParams {
  resource: string;
  action: string;
  version?: string;
}

export { type DataSourceApi, type DataSourceApiField, type DataSourceApiParam, type DataSourceApiParamLocation, type DynamicValue, type RemoteOptionMapping } from "@vef-framework-react/form-editor";
