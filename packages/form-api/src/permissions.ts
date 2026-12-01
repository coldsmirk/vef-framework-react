/**
 * Permission tokens enforced by the Go `sys/form_api` RPC resource.
 */
export const FORM_API_PERMISSIONS = {
  /**
   * Read the designer catalog (`find_catalog`) and management list (`find_page`).
   */
  query: "sys.form_api.query",
  /**
   * Create, update, delete entries and inspect candidates / operation descriptions.
   */
  manage: "sys.form_api.manage"
} as const;
