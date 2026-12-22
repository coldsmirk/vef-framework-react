import type {
  Block,
  ColumnDataType,
  DynamicSubformRows,
  FieldOptionSource,
  FixedRowColumn,
  FixedRowSource,
  FixedSubformRows,
  FormField,
  SubformNode,
  Validatable
} from "../../types";

import { isDeepEqual } from "@vef-framework-react/shared";

import { assertNever } from "../assert-never";
import { isKeyedNode } from "../keys";
import { isTreeSelectField } from "../options";
import { DEFAULT_FIXED_GROUP_DISPLAY, getDynamicSubformRows, isFixedSubform } from "./subform";
import { isLeafField } from "./walk";

/**
 * Cross-device data-contract synchronization for twin nodes (same value scope,
 * same data-binding key on PC and mobile).
 *
 * The two device presentations may lay out their trees independently, but the
 * DATA layer is shared: a keyed node binds one value on both devices, so
 * editing a data-contract property on one device propagates to its twin on the
 * other device within the same undo step. Purely presentational properties
 * (`label`, `placeholder`, `helperText`, `size`, `item.title`, `item.width`,
 * `group.display`, `addLabel`, `variant`, layout sizing, `template` columns,
 * etc.) stay device-local.
 *
 * Date granularity is a data-contract property too, but it is deliberately not
 * handled here: switching it also invalidates date literals in linkage, so the
 * store's `setDateGranularity` action owns it end to end — field, twin and
 * linkage scrub in one step.
 *
 * Identity contract: when no data-contract property changed or the twin is
 * already aligned (or incompatible), the input twin reference is returned
 * unchanged so untouched branches keep structural sharing.
 */

type ValidationRules = NonNullable<Validatable["validate"]>;

/**
 * Distinct widget types that bind the same runtime value shape and share
 * data-contract properties (e.g. `code-editor` degrades to `textarea` during
 * PC → mobile conversion, and `select`/`radio` or `multi-select`/`checkbox-group`
 * are alternate controls over the same flat option source, and `switch` /
 * `checkbox` over the same boolean).
 *
 * `tree-select` and `tree-multi-select` are deliberately excluded from the flat
 * choice families: flat controls project top-level options only, whereas tree
 * controls project the full hierarchy and carry `leafOnly`, so each tree type
 * only syncs with an identical tree twin (`aType === bType`).
 */
const CONTRACT_EQUIVALENT_FAMILIES: Readonly<Record<string, string>> = {
  "code-editor": "multiline-text",
  textarea: "multiline-text",
  select: "single-choice",
  radio: "single-choice",
  "multi-select": "multi-choice",
  "checkbox-group": "multi-choice",
  switch: "boolean",
  checkbox: "boolean"
};

/**
 * Leaf field types that own an option source (`dataSource`).
 */
const OPTION_SOURCE_FIELD_TYPES: ReadonlySet<string> = new Set([
  "select",
  "multi-select",
  "tree-select",
  "tree-multi-select",
  "radio",
  "checkbox-group"
]);

/**
 * Leaf field types that do not support static `validate` rules.
 */
const NON_VALIDATABLE_LEAF_TYPES: ReadonlySet<string> = new Set(["switch"]);

/**
 * Whether two leaf controls bind the same kind of value, so each can stand for
 * the other on its own device.
 */
export function areContractCompatibleLeafTypes(aType: string, bType: string): boolean {
  if (aType === bType) {
    return true;
  }

  const familyA = CONTRACT_EQUIVALENT_FAMILIES[aType];

  return familyA !== undefined && familyA === CONTRACT_EQUIVALENT_FAMILIES[bType];
}

/**
 * Strip `undefined`-valued entries from a `validate` object so cleared rules
 * compare equal to omitted keys and never leave dangling `undefined` slots on
 * the synced twin.
 */
function normalizeValidate(validate: ValidationRules | undefined): ValidationRules | undefined {
  if (validate === undefined) {
    return undefined;
  }

  const entries = Object.entries(validate).filter(([, value]) => value !== undefined);

  return entries.length === 0 ? undefined : (Object.fromEntries(entries) as ValidationRules);
}

function readValidate(field: FormField): ValidationRules | undefined {
  return NON_VALIDATABLE_LEAF_TYPES.has(field.type)
    ? undefined
    : normalizeValidate((field as Validatable).validate);
}

function readDataSource(field: FormField): FieldOptionSource | undefined {
  return (field as { dataSource?: FieldOptionSource }).dataSource;
}

function readColumnType(field: FormField): ColumnDataType | undefined {
  return (field as { columnType?: ColumnDataType }).columnType;
}

function readPrecision(field: FormField): number | undefined {
  return field.type === "number" ? field.precision : undefined;
}

function readUploadMaxCount(field: FormField): number | undefined {
  return field.type === "upload" ? field.maxCount : undefined;
}

function readLeafOnly(field: FormField): boolean | undefined {
  return isTreeSelectField(field) && field.leafOnly === true
    ? true
    : undefined;
}

function fixedRowSourceContractChanged(before: FixedRowSource, after: FixedRowSource): boolean {
  if (before === after) {
    return false;
  }

  if (before.kind !== after.kind) {
    return true;
  }

  switch (before.kind) {
    case "single": {
      return !isDeepEqual(before.dataSource, (after as Extract<FixedRowSource, { kind: "single" }>).dataSource);
    }

    case "grouped": {
      const next = after as Extract<FixedRowSource, { kind: "grouped" }>;

      return before.group.key !== next.group.key || !isDeepEqual(before.groups, next.groups);
    }

    default: {
      return assertNever(before);
    }
  }
}

function subformRowsContractChanged(before: SubformNode, after: SubformNode): boolean {
  if (before.rows === after.rows) {
    return false;
  }

  const beforeFixed = isFixedSubform(before);
  const afterFixed = isFixedSubform(after);

  if (beforeFixed !== afterFixed) {
    return true;
  }

  if (beforeFixed && afterFixed) {
    return before.rows.item.key !== after.rows.item.key
      || (before.rows.required === true) !== (after.rows.required === true)
      || fixedRowSourceContractChanged(before.rows.rowSource, after.rows.rowSource);
  }

  const beforeDynamic = getDynamicSubformRows(before);
  const afterDynamic = getDynamicSubformRows(after);

  return beforeDynamic.min !== afterDynamic.min || beforeDynamic.max !== afterDynamic.max;
}

function leafContractChanged(before: FormField, after: FormField): boolean {
  if (before.type !== after.type) {
    return false;
  }

  if (!isDeepEqual(readValidate(before), readValidate(after))) {
    return true;
  }

  if (
    OPTION_SOURCE_FIELD_TYPES.has(before.type)
    && !isDeepEqual(readDataSource(before), readDataSource(after))
  ) {
    return true;
  }

  if (readColumnType(before) !== readColumnType(after)) {
    return true;
  }

  if (before.type === "number" && readPrecision(before) !== readPrecision(after)) {
    return true;
  }

  if (isTreeSelectField(before) && readLeafOnly(before) !== readLeafOnly(after)) {
    return true;
  }

  return before.type === "upload" && readUploadMaxCount(before) !== readUploadMaxCount(after);
}

/**
 * Fast-path check reporting whether an edit from `before` to `after` changed
 * any data-contract property that must propagate to a cross-device twin.
 * Lets the store skip scope/twin lookups on purely presentational edits
 * (e.g. keystrokes in `label`, `placeholder`, `item.title`, `group.display`,
 * `addLabel`).
 */
export function hasNodeContractChange(before: Block, after: Block): boolean {
  if (!isKeyedNode(before) || !isKeyedNode(after) || before.key !== after.key) {
    return false;
  }

  if (before.type === "subform" && after.type === "subform") {
    return subformRowsContractChanged(before, after);
  }

  if (isLeafField(before) && isLeafField(after)) {
    return leafContractChanged(before, after);
  }

  return false;
}

function syncFixedRowSourceToTwin(after: FixedRowSource, twin: SubformNode): FixedRowSource {
  switch (after.kind) {
    case "single": {
      return {
        kind: "single",
        dataSource: after.dataSource
      };
    }

    case "grouped": {
      // Preserve the twin's own `group.display` when it is already grouped;
      // default to `{ kind: "column" }` when switching from single or dynamic.
      const display = isFixedSubform(twin) && twin.rows.rowSource.kind === "grouped"
        ? twin.rows.rowSource.group.display
        : { ...DEFAULT_FIXED_GROUP_DISPLAY };

      return {
        kind: "grouped",
        group: {
          key: after.group.key,
          display
        },
        groups: after.groups
      };
    }

    default: {
      return assertNever(after);
    }
  }
}

function syncSubformRowsToTwin(after: SubformNode, twin: SubformNode): SubformNode {
  if (isFixedSubform(after)) {
    // Preserve the twin's own presentation settings (`item.title` / `item.width`)
    // when it is already fixed; omit them on a dynamic → fixed switch so the
    // twin keeps device defaults instead of inheriting the other device's copy.
    const nextItem: FixedRowColumn = {
      key: after.rows.item.key,
      ...isFixedSubform(twin) && twin.rows.item.title !== undefined && { title: twin.rows.item.title },
      ...isFixedSubform(twin) && twin.rows.item.width !== undefined && { width: twin.rows.item.width }
    };

    const nextRows: FixedSubformRows = {
      mode: "fixed",
      item: nextItem,
      rowSource: syncFixedRowSourceToTwin(after.rows.rowSource, twin),
      ...after.rows.required !== undefined && { required: after.rows.required }
    };

    if (isFixedSubform(twin) && isDeepEqual(twin.rows, nextRows)) {
      return twin;
    }

    return { ...twin, rows: nextRows };
  }

  const afterDynamic = getDynamicSubformRows(after);
  const nextRows: DynamicSubformRows = { mode: "dynamic" };

  if (afterDynamic.min !== undefined) {
    nextRows.min = afterDynamic.min;
  }

  if (afterDynamic.max !== undefined) {
    nextRows.max = afterDynamic.max;
  }

  // Preserve the twin's own dynamic add-button copy when it is already dynamic.
  if (twin.rows?.mode === "dynamic" && twin.rows.addLabel !== undefined) {
    nextRows.addLabel = twin.rows.addLabel;
  }

  if (
    !isFixedSubform(twin)
    && (
      (twin.rows === undefined && nextRows.min === undefined && nextRows.max === undefined)
      || (twin.rows !== undefined && isDeepEqual(twin.rows, nextRows))
    )
  ) {
    return twin;
  }

  return { ...twin, rows: nextRows };
}

function setOrDeleteProperty<T extends object, K extends keyof T>(
  target: T,
  key: K,
  value: T[K] | undefined
): void {
  if (value === undefined) {
    delete target[key];
  } else {
    target[key] = value;
  }
}

/**
 * Align `twin` with the data contract of `after`: only the properties that
 * changed since `before`, or all of them when there is no `before`.
 */
function syncLeafContractToTwin(before: FormField | undefined, after: FormField, twin: FormField): FormField {
  if ((before !== undefined && before.type !== after.type) || !areContractCompatibleLeafTypes(after.type, twin.type)) {
    return twin;
  }

  let next: FormField = twin;

  const align = (property: string, read: (field: FormField) => unknown): void => {
    const value = read(after);

    if ((before !== undefined && isDeepEqual(read(before), value)) || isDeepEqual(read(next), value)) {
      return;
    }

    const draft: Record<string, unknown> = { ...next };

    setOrDeleteProperty(draft, property, value);
    next = draft as unknown as FormField;
  };

  // A control without rules has none to share, so its twin gives up its own:
  // one device demanding what the other cannot is what a deploy refuses.
  if (!NON_VALIDATABLE_LEAF_TYPES.has(twin.type)) {
    align("validate", readValidate);
  }

  if (OPTION_SOURCE_FIELD_TYPES.has(after.type) && OPTION_SOURCE_FIELD_TYPES.has(twin.type)) {
    align("dataSource", readDataSource);
  }

  align("columnType", readColumnType);

  if (after.type === "number" && twin.type === "number") {
    align("precision", readPrecision);
  }

  if (after.type === "upload" && twin.type === "upload") {
    align("maxCount", readUploadMaxCount);
  }

  if (isTreeSelectField(after) && isTreeSelectField(twin)) {
    align("leafOnly", readLeafOnly);
  }

  return next;
}

/**
 * Whether two blocks can be the same binding on PC and mobile: two subforms, or
 * two leaf fields whose controls hold the same value shape.
 */
export function canShareBinding(a: Block, b: Block): boolean {
  return isLeafField(a) && isLeafField(b)
    ? areContractCompatibleLeafTypes(a.type, b.type)
    : a.type === "subform" && b.type === "subform";
}

/**
 * Give `block` the whole data contract of `source`, the block it now shares a
 * key with on the other device. Presentational properties stay its own, and so
 * does date granularity, which the store aligns together with the linkage
 * literals it invalidates.
 */
export function adoptNodeContract(source: Block, block: Block): Block {
  if (source.type === "subform" && block.type === "subform") {
    return syncSubformRowsToTwin(source, block);
  }

  if (isLeafField(source) && isLeafField(block)) {
    return syncLeafContractToTwin(undefined, source, block);
  }

  return block;
}

/**
 * Propagate any data-contract property that changed between `before` and
 * `after` onto `twin` (the opposite device's same-scope, same-key node).
 *
 * Returns `twin` unchanged when no contract property changed, the two nodes
 * have incompatible types, or `twin` already carries the updated values.
 */
export function syncNodeContractToTwin(before: Block, after: Block, twin: Block): Block {
  if (!hasNodeContractChange(before, after)) {
    return twin;
  }

  if (before.type === "subform" && after.type === "subform" && twin.type === "subform") {
    return syncSubformRowsToTwin(after, twin);
  }

  if (isLeafField(before) && isLeafField(after) && isLeafField(twin)) {
    return syncLeafContractToTwin(before, after, twin);
  }

  return twin;
}
