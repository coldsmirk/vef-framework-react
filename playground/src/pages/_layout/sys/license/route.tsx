import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";
import { LicensePage } from "@vef-framework-react/license";

export const Route = createFileRoute("/_layout/sys/license")({
  component: RouteComponent
});

function RouteComponent(): ReactNode {
  return <LicensePage />;
}
