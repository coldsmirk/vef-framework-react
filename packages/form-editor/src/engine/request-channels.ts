import type { DataSourceApiParam, DataSourceApiParamLocation } from "../types";

/**
 * The two symmetric request parameter channels on a remote form request,
 * ordered canonically for traversal, validation, and reconciliation.
 */
export const REQUEST_PARAM_CHANNELS: readonly DataSourceApiParamLocation[] = ["params", "meta"];

/**
 * Resolve a catalog parameter's target request channel, defaulting to
 * `"params"` when `in` is omitted.
 */
export function paramChannelOf(param: Pick<DataSourceApiParam, "in">): DataSourceApiParamLocation {
  return param.in ?? "params";
}
