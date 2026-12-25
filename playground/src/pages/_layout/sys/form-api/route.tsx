import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";
import { toFormContextSources } from "@vef-framework-react/approval";
import { FormApiCatalogPage } from "@vef-framework-react/form-api";

export const Route = createFileRoute("/_layout/sys/form-api")({
  component: RouteComponent
});

const CONTEXT_SOURCES = toFormContextSources(undefined);

function RouteComponent(): ReactNode {
  return <FormApiCatalogPage contextSources={CONTEXT_SOURCES} />;
}
