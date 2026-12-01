import type { ReactNode } from "react";

/**
 * Props for {@link FormApiCatalogPage}.
 */
export interface FormApiCatalogPageProps {
  /**
   * Optional heading shown above the catalog table toolbar.
   */
  title?: ReactNode;
  /**
   * LocalStorage key for persisting ProTable column settings.
   *
   * @default "sys.form_api"
   */
  columnStorageKey?: string;
  /**
   * Override permission tokens enforced on management actions.
   */
  permissions?: {
    manage?: string;
  };
}
