import type { SelectProps } from "antd";
import type { ReactElement } from "react";

import type { SelectOption } from ".";

import { Select } from "antd";

import { filterOptionByLabel } from "./filter";

/**
 * The longest list a reader takes in at a glance; one more option and the
 * select offers a search.
 */
const MAX_OPTIONS_WITHOUT_SEARCH = 4;

const SEARCH_BY_LABEL = { filterOption: filterOptionByLabel };

/**
 * The props for the `SearchableSelect` component. `fieldNames` is absent
 * because the list is counted and matched by `label` / `options`, and antd's
 * deprecated search props because `showSearch` carries the whole search.
 */
export type SearchableSelectProps<TValue = any, TOption extends SelectOption = SelectOption>
  = Omit<SelectProps<TValue, TOption>, "fieldNames" | "filterOption" | "optionFilterProp">;

/**
 * A `Select` over an in-memory option list that decides by itself whether the
 * list is worth searching: past {@link MAX_OPTIONS_WITHOUT_SEARCH} options it
 * takes a query and matches it against the labels the reader sees. Use it where
 * the list's length depends on data or may grow, so no call site has to
 * remember to turn the search on.
 *
 * `showSearch` replaces the decision, for a list searched by more than its
 * label or by the server. `mode="tags"` always takes a query, since typing is
 * how it receives values.
 */
export function SearchableSelect<TValue = any, TOption extends SelectOption = SelectOption>({
  mode,
  options,
  showSearch,
  ...props
}: SearchableSelectProps<TValue, TOption>): ReactElement {
  const search = showSearch ?? ((mode === "tags" || isLongList(options)) && SEARCH_BY_LABEL);

  return <Select<TValue, TOption> {...props} mode={mode} options={options} showSearch={search} />;
}

/**
 * Whether the list holds more options than fit a glance. A group counts for the
 * options it holds, not for itself.
 */
function isLongList(options: readonly SelectOption[] = []): boolean {
  let count = 0;

  for (const option of options) {
    count += Array.isArray(option.options) ? option.options.length : 1;
  }

  return count > MAX_OPTIONS_WITHOUT_SEARCH;
}
