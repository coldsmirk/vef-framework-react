import type { FormFieldDefinition } from "@vef-framework-react/approval-flow-editor";
import type { FormSchema } from "@vef-framework-react/form-editor";
import type { ReactNode } from "react";

import type { FormMigrationPreview, FormMigrationRules } from "../../../types";
import type { MigrationRow } from "./form-migration";

import { useMutation } from "@vef-framework-react/core";
import { useState } from "react";

import { useFlowApi } from "../../../api";
import { initialRows, needsMigrationDialog, suggestRenames, toFieldMigrations } from "./form-migration";
import { FormMigrationDialog } from "./form-migration-dialog";

/**
 * The design a flow with storage tables is about to be saved with, and the
 * published design its existing data comes from.
 */
export interface FormMigrationRequest {
  flowId: string;
  /**
   * The flow's storage table name, for the dialog's summary.
   */
  tableName: string;
  /**
   * The design being saved.
   */
  formSchema: FormSchema | null | undefined;
  /**
   * The published version's design. Its node ids tell a field whose key was
   * edited from one replaced by a new field, so renames are proposed rather
   * than asked.
   */
  baseSchema?: FormSchema | null;
  /**
   * The published and the saved design's fields, for the dialog's labels and
   * rename candidates.
   */
  baseFields?: FormFieldDefinition[] | null;
  draftFields?: FormFieldDefinition[];
}

export interface FormMigrationSettlement {
  /**
   * Settles how existing data moves into the design, before anything is
   * written: renames the designer can tell are proposed, and any change
   * beyond added or restored fields goes to the user through the dialog.
   * Answers the rules to deploy with (`DeployFlowParams.formMigration`), or
   * undefined when the user backs out; rejects when a preview fails.
   */
  settle: (request: FormMigrationRequest) => Promise<FormMigrationRules | undefined>;
  /**
   * The migration dialog while a settlement waits on the user; render it
   * anywhere in the designer.
   */
  dialog: ReactNode;
}

interface PendingMigration {
  request: FormMigrationRequest;
  rows: MigrationRow[];
  preview: FormMigrationPreview;
  resolve: (rules: FormMigrationRules | undefined) => void;
}

/**
 * The confirmation a flow with storage tables passes before a redesign is
 * saved, for any designer: the framework's own and a host's.
 */
export function useFormMigration(): FormMigrationSettlement {
  const flowApi = useFlowApi();
  const previewMigration = useMutation({ mutationFn: flowApi.previewFormMigration, meta: { shouldShowSuccessFeedback: false } });
  const [pending, setPending] = useState<PendingMigration | null>(null);

  async function settle(request: FormMigrationRequest): Promise<FormMigrationRules | undefined> {
    const { flowId, baseSchema } = request;
    const formSchema = request.formSchema ?? undefined;

    // The rows extended by the renames a preview newly suggests; undefined
    // when it suggests none.
    const withRenames = (rows: MigrationRow[], current: FormMigrationPreview): MigrationRow[] | undefined => {
      const renames = Object.entries(suggestRenames(baseSchema, formSchema, current.changes))
        .filter(([key]) => rows.every(row => row.key !== key));

      return renames.length === 0 ? undefined : [...rows, ...initialRows(Object.fromEntries(renames))];
    };

    let rows: MigrationRow[] = [];
    let preview = await previewMigration.mutateAsync({ flowId, formSchema });

    // A detail table's columns are diffed only once the preview reads the
    // table from its source, so pairing a renamed table may pair its columns
    // on the next round. Every round adds rows, so the rounds end.
    for (let next = withRenames(rows, preview); next !== undefined; next = withRenames(rows, preview)) {
      const fields = toFieldMigrations(next, preview.changes);

      rows = next;
      preview = await previewMigration.mutateAsync({
        flowId,
        formSchema,
        formMigration: { fields }
      });
    }

    if (!needsMigrationDialog(preview)) {
      return { fields: toFieldMigrations(rows, preview.changes) };
    }

    const { promise, resolve } = Promise.withResolvers<FormMigrationRules | undefined>();

    setPending({
      request,
      rows,
      preview,
      resolve
    });

    return promise;
  }

  function finish(rules: FormMigrationRules | undefined): void {
    pending?.resolve(rules);
    setPending(null);
  }

  const dialog = pending && (
    <FormMigrationDialog
      baseFields={pending.request.baseFields}
      draftFields={pending.request.draftFields}
      flowId={pending.request.flowId}
      formSchema={pending.request.formSchema ?? null}
      initialPreview={pending.preview}
      initialRows={pending.rows}
      tableName={pending.request.tableName}
      onCancel={() => finish(undefined)}
      onConfirm={finish}
    />
  );

  return { settle, dialog };
}
