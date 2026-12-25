import type { LinkageContextSource } from "@vef-framework-react/form-editor";
import type { ReactNode } from "react";

/**
 * Props for {@link FormApiCatalogPage}.
 */
export interface FormApiCatalogPageProps {
  /**
   * The context properties a parameter's default value can reference: those the
   * forms picking these APIs run under, declared as for the form designer's
   * `contextSources`. For approval forms pass `toFormContextSources` of
   * `@vef-framework-react/approval`. Omitted, there is nothing to reference and
   * a default is a literal or an expression.
   */
  contextSources?: readonly LinkageContextSource[];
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
