import type { ImportLicenseParams, LicenseState, LicenseStatus, LicenseSummary } from "@vef-framework-react/license";

import { isLicenseUsable } from "@vef-framework-react/license";

import { defineMock } from "../define-mock";

/**
 * The license states the page can be opened in, picked with `?license=` on the
 * address the playground is loaded with (`/sys/license?license=missing`) — read
 * once here, since the router drops unknown search parameters as it lands.
 * Importing any license turns the deployment into an active one until the next
 * reload.
 */
const SCENARIOS = ["active", "expiring", "grace", "expired", "missing", "deployment_mismatch"] as const;

type Scenario = typeof SCENARIOS[number];

const requested = new URLSearchParams(location.search).get("license");
const initialScenario: Scenario = SCENARIOS.find(item => item === requested) ?? "active";

const DAY = 86_400_000;
const GRACE_DAYS = 15;
const DEPLOYMENT_CODE = "2029a69e-17e9-4d8c-86da-b92579ba66ba";

const CATALOG: ReadonlyArray<readonly [string, string]> = [
  ["scp", "智慧协同管理系统"],
  ["hr", "人力资源管理系统"],
  ["mms", "智慧医务管理系统"],
  ["sch", "智能排班管理系统"],
  ["dpr", "医患关系管理系统"],
  ["tem", "培训考试管理系统"],
  ["mqm", "医疗质量管理系统"],
  ["aprs", "绩效考核管理系统"]
];

let imported = false;

function scenario(): Scenario {
  return imported ? "active" : initialScenario;
}

/**
 * Days from now to the license's expiry in each scenario.
 */
const EXPIRY_OFFSET_DAYS: Readonly<Record<Exclude<Scenario, "missing">, number>> = {
  active: 335,
  expiring: 18,
  grace: -6,
  expired: -20,
  deployment_mismatch: 200
};

function statusOf(current: Scenario): LicenseStatus {
  const now = Date.now();
  const checkedAt = new Date(now).toISOString();

  if (current === "missing") {
    return {
      state: "missing",
      reason: "no license has been imported",
      product: "smp",
      productName: "智慧管理平台",
      deploymentCode: DEPLOYMENT_CODE,
      entitlements: [],
      restartRequired: false,
      checkedAt
    };
  }

  const state: LicenseState = current;
  const expiresAt = new Date(now + EXPIRY_OFFSET_DAYS[current] * DAY).toISOString();

  return {
    state,
    reason: current === "deployment_mismatch" ? `bound to deployment 7c41d2e0-5b9a-4f3e-a812-3d6c09e4b177, this is ${DEPLOYMENT_CODE}` : undefined,
    product: "smp",
    productName: "智慧管理平台",
    deploymentCode: DEPLOYMENT_CODE,
    license: {
      version: 1,
      id: "dcga3dqlsi8c73c8gfjg",
      product: "smp",
      licensee: "清镇市第一人民医院",
      deploymentCode: current === "deployment_mismatch" ? "7c41d2e0-5b9a-4f3e-a812-3d6c09e4b177" : DEPLOYMENT_CODE,
      issuedAt: new Date(now - 30 * DAY).toISOString(),
      expiresAt,
      entitlements: CATALOG.map(([code]) => { return { code }; })
    },
    importedAt: new Date(now - 30 * DAY + 33 * 60_000).toISOString(),
    graceEndsAt: new Date(Date.parse(expiresAt) + GRACE_DAYS * DAY).toISOString(),
    entitlements: CATALOG.map(([code, name]) => {
      return {
        code,
        name,
        known: true,
        expiresAt,
        state
      };
    }),
    restartRequired: false,
    checkedAt
  };
}

defineMock<void, LicenseStatus>("sys/license", "get_status", () => statusOf(scenario()));

defineMock<void, LicenseSummary>("sys/license", "get_summary", () => {
  const {
    state,
    productName,
    license,
    graceEndsAt
  } = statusOf(scenario());

  return {
    state,
    productName,
    licensee: license?.licensee,
    expiresAt: license?.expiresAt,
    graceEndsAt
  };
});

defineMock<void, string[]>("sys/license", "find_granted", () => {
  const status = statusOf(scenario());

  return status.entitlements.filter(entitlement => isLicenseUsable(entitlement.state)).map(entitlement => entitlement.code);
});

defineMock<ImportLicenseParams, LicenseStatus>("sys/license", "import", () => {
  imported = true;

  return statusOf("active");
});
