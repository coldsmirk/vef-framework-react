import type { FieldOption, FieldPermission, KeyedFormField } from "../types";
import type { RuntimeForm } from "./types";

import { isDeepEqual } from "@vef-framework-react/shared";

import { normalizeFieldValue } from "../engine/field-value";
import {
  getFieldPermission,
  isWritableFieldPermission,
  isWritableTargetField
} from "../engine/linkage";

/**
 * The single gate for every programmatic form-value write: the state lane's
 * `assign` applications (`applyScopedAssignments`) and the effect lane's
 * `set_fields` both land here, so disabled forms, server permission clamps,
 * widget value normalization, and meta-free semantics hold on every write path.
 *
 * - **Disabled guard**: a disabled (read-only) form never accepts programmatic
 * writes — historical records stay untouched by linkage actions.
 * - **Permission guard**: `fieldPermissions` is the firing scope's clamp map.
 * The root scope carries the host map; subform-row scopes pass `undefined`.
 * Non-writable keys (`"visible"` / `"hidden"`) are dropped silently.
 * - **Writable target guard**: `upload` fields are never written by
 * programmatic field assignments.
 * - **Normalization**: values are normalized to the exact wire/control shape
 * matching Go's `validateFormField` (see {@link normalizeFieldValue}); broken
 * references (`undefined`) or un-normalizable values clear the target to its
 * type-appropriate empty value.
 * - **No-op bail**: writing a value deeply equal to what the target already
 * holds is dropped so TanStack Form does not mint a fresh values reference and
 * re-fire `always` rules or churn selectors.
 * - **Meta-free**: writes never run the target's onChange listeners (so
 * programmatic writes never fire `change` / `commit` triggers) or mark the
 * field touched.
 */
export function writeFieldValue(args: {
  disabled?: boolean;
  fieldPermissions: Record<string, FieldPermission> | undefined;
  form: RuntimeForm;
  /**
   * The target's key within the firing value scope.
   */
  key: string;
  /**
   * Resolved option list for selection fields, when already known (static,
   * loaded codeSet, or cached remote). Used to align option value types
   * (e.g. number `1` ↔ string `"1"`) and drop values outside a known option set.
   */
  knownOptions?: readonly FieldOption[];
  /**
   * The scope's field-name prefix: `""` at the root, `"lines[0]."` in a row.
   */
  prefix: string;
  /**
   * The declared field being written. Non-writable fields (per
   * {@link isWritableTargetField}) are rejected before normalization.
   */
  targetField: KeyedFormField;
  value: unknown;
}): void {
  if (args.disabled) {
    return;
  }

  if (!isWritableFieldPermission(getFieldPermission(args.fieldPermissions, topLevelKey(args.key)))) {
    return;
  }

  if (!isWritableTargetField(args.targetField)) {
    return;
  }

  const name = `${args.prefix}${args.key}`;
  const value = normalizeFieldValue(args.targetField, args.value, args.knownOptions);

  if (isDeepEqual(args.form.getFieldValue(name), value)) {
    return;
  }

  args.form.setFieldValue(name, value, {
    dontRunListeners: true,
    dontUpdateMeta: true
  });
}

/**
 * The first path segment of a target key. A schema-authored target is a plain
 * scope-level key, but an untrusted schema may aim a path
 * (`"lines[0].amount"`) — the clamp addresses the top-level binding, so the
 * guard resolves it the way `resolveScopeValues` tokenizes names.
 */
function topLevelKey(key: string): string {
  return key.match(/[^.[\]]+/)?.[0] ?? key;
}
