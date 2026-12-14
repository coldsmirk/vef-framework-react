import type { HttpClient } from "@vef-framework-react/core";

import type { ImportLicenseParams, LicenseStatus, LicenseSummary } from "../types";

import { API_PATH, createApiRequest, useApiClient } from "@vef-framework-react/core";
import { useMemo } from "react";

const RESOURCE = "sys/license";

export async function getLicenseSummary(http: Readonly<HttpClient>): Promise<LicenseSummary> {
  const result = await http.post<LicenseSummary>(API_PATH, { data: createApiRequest(RESOURCE, "get_summary") });

  return result.data;
}

export async function findGrantedItems(http: Readonly<HttpClient>): Promise<string[]> {
  const result = await http.post<string[]>(API_PATH, { data: createApiRequest(RESOURCE, "find_granted") });

  return result.data;
}

export async function getLicenseStatus(http: Readonly<HttpClient>): Promise<LicenseStatus> {
  const result = await http.post<LicenseStatus>(API_PATH, { data: createApiRequest(RESOURCE, "get_status") });

  return result.data;
}

export async function importLicense(http: Readonly<HttpClient>, params: ImportLicenseParams): Promise<LicenseStatus> {
  const result = await http.post<LicenseStatus>(API_PATH, { data: createApiRequest(RESOURCE, "import", params) });

  return result.data;
}

export function useLicenseApi() {
  const client = useApiClient();

  return useMemo(() => {
    return {
      getLicenseSummary: client.createQueryFn<LicenseSummary>("license_get_summary", http => () => getLicenseSummary(http)),
      findGrantedItems: client.createQueryFn<string[]>("license_find_granted", http => () => findGrantedItems(http)),
      getLicenseStatus: client.createQueryFn<LicenseStatus>("license_get_status", http => () => getLicenseStatus(http)),
      importLicense: client.createMutationFn<LicenseStatus, ImportLicenseParams>("license_import", http => params => importLicense(http, params))
    };
  }, [client]);
}
