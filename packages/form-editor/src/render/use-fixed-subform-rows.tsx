import type { ReactElement } from "react";

import type { FixedRowSeedEntry } from "../engine/schema/subform";
import type { FieldOptionSource, FixedSubformRows, SubformNode } from "../types";

import { css } from "@emotion/react";
import { globalCssVars } from "@vef-framework-react/components";
import { useEffect, useMemo } from "react";

import { assertNever } from "../engine/assert-never";
import { selectableOptionsForField } from "../engine/options";
import {
  getFixedRowGroupKey,
  getFixedRowSources,
  isFixedSubform,
  readFixedRowGroup,
  readFixedRowItem
} from "../engine/schema/subform";
import { resolveScopeValues } from "../runtime/resolve-scope-values";
import { useFieldOptionsList } from "./data-source-context";
import { errorTextCss, helperTextCss } from "./parts/field-shell";
import { blankSubformRow } from "./submit";

const statusBoxCss = css({
  padding: "8px 0"
});

const EMPTY_SOURCES: readonly FieldOptionSource[] = [];

interface FixedRowsFormLike {
  setFieldValue: (name: never, value: never) => void;
  store: { state: { values: Record<string, unknown> } };
}

export interface FixedSubformRowsState {
  loading: boolean;
  error: boolean;
  empty: boolean;
}

function fixedRowIdentity(groupValue: string | undefined, itemValue: string | number): string {
  return groupValue === undefined
    ? String(itemValue)
    : JSON.stringify([groupValue, String(itemValue)]);
}

/**
 * Reconcile a fixed-row subform's current form rows against the latest
 * resolved entries. Returns `null` when the rows already match `entries`
 * (same count, order, group snapshot, and item snapshot), avoiding redundant
 * store writes.
 *
 * When the resolved items change (e.g. a bound parameter on a remote source
 * changed), rows are rebuilt in declared order while preserving user-entered
 * template cells for rows whose identity (`item.value` in single mode, or
 * `(group.value, item.value)` in grouped mode) survives.
 */
export function reconcileFixedRows(
  currentRows: Array<Record<string, unknown>>,
  entries: readonly FixedRowSeedEntry[],
  subform: SubformNode,
  fixed: FixedSubformRows
): Array<Record<string, unknown>> | null {
  const itemKey = fixed.item.key;
  const groupKey = getFixedRowGroupKey(fixed);

  if (
    currentRows.length === entries.length
    && entries.every((entry, index) => {
      const row = currentRows[index];
      const existingItem = readFixedRowItem(row, itemKey);

      if (
        existingItem === undefined
        || String(existingItem.value) !== String(entry.item.value)
        || existingItem.label !== entry.item.label
      ) {
        return false;
      }

      if (groupKey === undefined) {
        return true;
      }

      const existingGroup = readFixedRowGroup(row, groupKey);

      return existingGroup !== undefined
        && entry.group !== undefined
        && existingGroup.value === entry.group.value
        && existingGroup.label === entry.group.label;
    })
  ) {
    return null;
  }

  const existingByIdentity = new Map<string, Record<string, unknown>>();

  for (const row of currentRows) {
    const existingItem = readFixedRowItem(row, itemKey);

    if (existingItem === undefined) {
      continue;
    }

    if (groupKey === undefined) {
      existingByIdentity.set(fixedRowIdentity(undefined, existingItem.value), row);
      continue;
    }

    const existingGroup = readFixedRowGroup(row, groupKey);

    if (existingGroup !== undefined) {
      existingByIdentity.set(fixedRowIdentity(existingGroup.value, existingItem.value), row);
    }
  }

  return entries.map(entry => {
    const identity = fixedRowIdentity(groupKey === undefined ? undefined : entry.group?.value, entry.item.value);
    const prior = existingByIdentity.get(identity);
    const base = prior ? { ...prior } : blankSubformRow(subform);

    return {
      ...base,
      ...groupKey !== undefined && entry.group !== undefined && {
        [groupKey]: {
          value: entry.group.value,
          label: entry.group.label
        }
      },
      [itemKey]: {
        value: entry.item.value,
        label: entry.item.label
      }
    };
  });
}

/**
 * Derive stable, unique React row keys for fixed-row records from each row's
 * snapshotted group + item values, so surviving rows retain their component
 * identity when a bound parameter re-resolves a source and identical item
 * values in different groups stay distinct.
 */
export function deriveFixedRowKeys(rows: readonly unknown[], fixed: FixedSubformRows): string[] {
  const counts = new Map<string, number>();
  const itemKey = fixed.item.key;
  const groupKey = getFixedRowGroupKey(fixed);

  return rows.map((row, index) => {
    const item = readFixedRowItem(row, itemKey);
    const group = groupKey === undefined ? undefined : readFixedRowGroup(row, groupKey);
    const base = item === undefined
      ? `fixed-idx-${index}`
      : groupKey === undefined
        ? `fixed-${String(item.value)}`
        : `fixed-${group?.value ?? ""}\u{0}${String(item.value)}`;
    const seen = counts.get(base) ?? 0;

    counts.set(base, seen + 1);

    return seen === 0 ? base : `${base}#${seen}`;
  });
}

/**
 * Manage fixed-row seeding and bound-parameter re-resolution for a subform
 * (single-source and grouped alike).
 *
 * - Non-fixed subforms are a no-op (returns `null`).
 * - Stored non-empty `initialValues` (detail view, approver view, resubmit)
 * lock the subform to those stored rows (group snapshots included) and pass
 * an empty source list to `useFieldOptionsList`, so no fetch ever runs.
 * - Empty initial values (new fill) resolve every source independently through
 * `useFieldOptionsList`, omitting empty groups, clearing the entire table to
 * `[]` if any group fails (so `required` blocks submit), and reconciling rows
 * while preserving surviving cells by `(group.value, item.value)`.
 */
export function useFixedSubformRows(args: {
  arrayName: string;
  form: FixedRowsFormLike;
  initialValues: Record<string, unknown> | undefined;
  namePrefix: string;
  rowsEmpty: boolean;
  subform: SubformNode;
}): FixedSubformRowsState | null {
  const {
    arrayName,
    form,
    initialValues,
    namePrefix,
    rowsEmpty,
    subform
  } = args;
  const fixed = isFixedSubform(subform) ? subform.rows : undefined;
  const lockedToStoredRows = useMemo(() => {
    if (!fixed || !initialValues) {
      return false;
    }

    const scopeValues = resolveScopeValues(initialValues, namePrefix);
    const initialRows = scopeValues[subform.key];

    return Array.isArray(initialRows) && initialRows.length > 0;
  }, [fixed, initialValues, namePrefix, subform.key]);

  const sources = useMemo(
    () => fixed && !lockedToStoredRows ? getFixedRowSources(fixed) : EMPTY_SOURCES,
    [fixed, lockedToStoredRows]
  );
  const results = useFieldOptionsList(sources);
  const loading = !lockedToStoredRows && results.some(result => result.loading);
  const error = !lockedToStoredRows && results.some(result => result.error);

  useEffect(() => {
    if (!fixed || lockedToStoredRows || loading) {
      return;
    }

    const scopeValues = resolveScopeValues(form.store.state.values, namePrefix);
    const rawRows = scopeValues[subform.key];
    const currentRows = (Array.isArray(rawRows) ? rawRows : []) as Array<Record<string, unknown>>;

    if (error) {
      if (currentRows.length > 0) {
        form.setFieldValue(arrayName as never, [] as never);
      }

      return;
    }

    const entries: FixedRowSeedEntry[] = [];

    switch (fixed.rowSource.kind) {
      case "single": {
        const items = selectableOptionsForField(undefined, results[0]?.options ?? []);

        for (const item of items) {
          entries.push({ item });
        }

        break;
      }

      case "grouped": {
        for (const [index, group] of fixed.rowSource.groups.entries()) {
          const items = selectableOptionsForField(undefined, results[index]?.options ?? []);

          for (const item of items) {
            entries.push({
              group: { value: group.value, label: group.label },
              item
            });
          }
        }

        break;
      }

      default: {
        assertNever(fixed.rowSource);
      }
    }

    const nextRows = reconcileFixedRows(currentRows, entries, subform, fixed);

    if (nextRows !== null) {
      form.setFieldValue(arrayName as never, nextRows as never);
    }
  }, [arrayName, error, fixed, form, loading, lockedToStoredRows, namePrefix, results, rowsEmpty, subform]);

  if (!fixed) {
    return null;
  }

  return {
    loading,
    error,
    empty: !loading && !error && rowsEmpty
  };
}

/**
 * Inline status line shown inside a fixed-row subform when its row source is
 * loading, failed to resolve, or returned no items.
 */
export function FixedSubformStatusBanner({ status }: { status: FixedSubformRowsState | null }): ReactElement | null {
  if (!status) {
    return null;
  }

  if (status.loading) {
    return (
      <div css={statusBoxCss} role="status">
        <span css={helperTextCss}>正在加载行项目…</span>
      </div>
    );
  }

  if (status.error) {
    return (
      <div css={statusBoxCss} role="alert">
        <span css={errorTextCss}>行项目加载失败，请稍后重试</span>
      </div>
    );
  }

  if (status.empty) {
    return (
      <div css={statusBoxCss}>
        <span css={css([helperTextCss, { color: globalCssVars.colorTextTertiary }])}>暂无行项目</span>
      </div>
    );
  }

  return null;
}
