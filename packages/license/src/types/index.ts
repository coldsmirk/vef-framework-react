/**
 * The condition of a deployment's license, or of one grant in it.
 *
 * - `active` / `expiring` / `grace`: usable; `expiring` is inside the reminder
 * period before expiry, `grace` is past expiry but still working.
 * - every other state: unusable, so licensed features are refused.
 */
export type LicenseState
  = | "missing"
    | "invalid"
    | "product_mismatch"
    | "deployment_mismatch"
    | "maintenance_expired"
    | "clock_rollback"
    | "active"
    | "expiring"
    | "grace"
    | "expired";

/**
 * One grant listed in a license file.
 */
export interface LicenseEntitlement {
  code: string;
  /**
   * RFC 3339 instant; absent follows the license.
   */
  expiresAt?: string;
}

/**
 * The signed payload of a license file.
 */
export interface License {
  version: number;
  id: string;
  product: string;
  licensee: string;
  deploymentCode?: string;
  issuedAt: string;
  /**
   * Absent means perpetual.
   */
  expiresAt?: string;
  maintenanceExpiresAt?: string;
  entitlements: LicenseEntitlement[];
  limits?: Record<string, number>;
}

/**
 * How one grant of the license stands.
 */
export interface EntitlementStatus {
  code: string;
  /**
   * Empty when this release's catalog does not know the item.
   */
  name: string;
  known: boolean;
  expiresAt?: string;
  state: LicenseState;
}

/**
 * The full license status served to administrators by `sys/license.get_status`.
 */
export interface LicenseStatus {
  state: LicenseState;
  reason?: string;
  product: string;
  productName: string;
  /**
   * What a deployment sends the vendor when applying for a bound license.
   */
  deploymentCode: string;
  license?: License;
  importedAt?: string;
  graceEndsAt?: string;
  entitlements: EntitlementStatus[];
  /**
   * The licensed features differ from those the running service assembled.
   */
  restartRequired: boolean;
  checkedAt: string;
}

/**
 * The public summary served by `sys/license.get_summary`, readable before sign-in.
 */
export interface LicenseSummary {
  state: LicenseState;
  productName: string;
  licensee?: string;
  expiresAt?: string;
  graceEndsAt?: string;
}

export interface ImportLicenseParams {
  content: string;
}
