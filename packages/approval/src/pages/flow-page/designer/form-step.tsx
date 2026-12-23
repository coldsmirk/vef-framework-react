import type { DeviceRegistries, FormSchema } from "@vef-framework-react/form-editor";
import type { ReactNode } from "react";

import { globalCssVars, Stack } from "@vef-framework-react/components";

import { ApprovalFormEditor } from "../../../components/form-editor";

export interface FormStepProps {
  /**
   * Shown above the editor: whether the form's data goes to storage tables
   * too.
   */
  toolbar?: ReactNode;
  /**
   * Seed for redesigning an existing flow; honored on the editor's first
   * mount only.
   */
  initialSchema?: FormSchema;
  /**
   * The approval-profile registries, owned by the designer so the editor and
   * the save gate share one instance.
   */
  registries: DeviceRegistries;
  onSchemaChange: (schema: FormSchema) => void;
}

/**
 * Step 2 — design the form. The rich schema deploys verbatim
 * (`DeployFlowCmd.FormSchema`); the backend derives the flat field list at
 * deploy.
 *
 * Every diagnostic — the editor's structural ones and the approval contract's
 * (the bridge projection, a client-side pre-check of the server parser) —
 * lives in the editor's own status bar, where each one jumps to its field, so
 * the canvas keeps its full height; the wizard's footer only says why the step
 * cannot advance. `ApprovalFormEditor` reports both kinds, and offers the
 * applicant attributes and the host's form globals as system variables.
 */
export function FormStep({
  toolbar,
  initialSchema,
  registries,
  onSchemaChange
}: FormStepProps) {
  return (
    <Stack gap={8} style={{ height: "100%", minHeight: 0 }}>
      {toolbar}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          border: `1px solid ${globalCssVars.colorBorderSecondary}`,
          borderRadius: 8,
          overflow: "hidden"
        }}
      >
        <ApprovalFormEditor
          initialSchema={initialSchema}
          registries={registries}
          onSchemaChange={onSchemaChange}
        />
      </div>
    </Stack>
  );
}
