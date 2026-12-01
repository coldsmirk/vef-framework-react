import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";
import { FormApiCatalogPage } from "@vef-framework-react/form-api";

export const Route = createFileRoute("/_layout/sys/form-api")({
  component: RouteComponent
});

function RouteComponent(): ReactNode {
  return <FormApiCatalogPage />;
}
