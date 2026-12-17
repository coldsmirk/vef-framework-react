import type { FieldOption } from "../types";

import { assertNever } from "./assert-never";
import { isRecord } from "./validation";

/**
 * Indices from the root list down through `children` to one item; empty for
 * the root list itself.
 */
export type OptionItemPath = readonly number[];

type ScalarMember = "label" | "value" | "disabled" | "description";

/**
 * Something that keeps a value from being read as a {@link FieldOption} list,
 * located by the item it concerns and, where it is one member of that item,
 * the member. A stored list is held to the type alone; a list entered fresh
 * (see {@link importOptionList}) is also held to the import bar, whose
 * problems a stored list never reports.
 */
export type OptionListProblem
  = | { code: "not_a_list"; item: OptionItemPath; member?: "children" }
    | { code: "not_an_object"; item: OptionItemPath }
    | { code: "missing"; item: OptionItemPath; member: "label" | "value" }
    | { code: "wrong_type"; item: OptionItemPath; member: ScalarMember }
    | { code: "empty_list"; item: OptionItemPath }
    | { code: "blank"; item: OptionItemPath; member: "label" | "value" }
    | { code: "nesting_not_allowed"; item: OptionItemPath; member: "children" }
    | { code: "unknown_member"; item: OptionItemPath; member: string }
    | { code: "repeated_value"; item: OptionItemPath; member: "value"; value: string; firstItem: OptionItemPath }
    | { code: "taken_value"; item: OptionItemPath; member: "value"; value: string };

/**
 * What a list entered fresh must meet beyond the {@link FieldOption} type.
 */
export interface OptionImportRules {
  /**
   * Whether items may nest `children`; a flat list refuses any item that has
   * some, while an empty `children` reads as none.
   */
  allowChildren: boolean;
  /**
   * Values the list the import joins already uses, compared as strings like
   * every option value; no imported item may take one.
   */
  takenValues: ReadonlySet<string>;
}

export type OptionImportResult
  = | { ok: true; options: FieldOption[] }
    | { ok: false; problems: OptionListProblem[] };

/**
 * The members {@link FieldOption} declares. An imported item naming another is
 * refused, since a misspelt `desc` would otherwise be dropped without a word.
 */
const OPTION_MEMBERS: ReadonlySet<string> = new Set(["label", "value", "disabled", "description", "children"]);

interface ReadState {
  problems: OptionListProblem[];
  /**
   * Present when the list is entered fresh: the rules it is held to, and where
   * each value was first seen, so a repeat names the item it repeats.
   */
  importing?: {
    rules: OptionImportRules;
    firstSeen: Map<string, OptionItemPath>;
  };
}

function readOptionItems(raw: unknown, owner: OptionItemPath, state: ReadState): FieldOption[] {
  if (!Array.isArray(raw)) {
    state.problems.push(owner.length === 0
      ? { code: "not_a_list", item: owner }
      : {
          code: "not_a_list",
          item: owner,
          member: "children"
        });

    return [];
  }

  const entries: unknown[] = raw;
  const options: FieldOption[] = [];

  for (const [index, entry] of entries.entries()) {
    const option = readOptionItem(entry, [...owner, index], state);

    if (option !== undefined) {
      options.push(option);
    }
  }

  return options;
}

function readLabel(entry: Record<string, unknown>, item: OptionItemPath, state: ReadState): string | undefined {
  const { label } = entry;

  if (label === undefined) {
    state.problems.push({
      code: "missing",
      item,
      member: "label"
    });
  } else if (typeof label !== "string") {
    state.problems.push({
      code: "wrong_type",
      item,
      member: "label"
    });
  } else if (state.importing !== undefined && label.trim().length === 0) {
    state.problems.push({
      code: "blank",
      item,
      member: "label"
    });
  } else {
    return label.trim();
  }

  return undefined;
}

function readValue(entry: Record<string, unknown>, item: OptionItemPath, state: ReadState): string | number | undefined {
  const { value } = entry;

  if (value === undefined) {
    state.problems.push({
      code: "missing",
      item,
      member: "value"
    });
    return undefined;
  }

  if (typeof value !== "string" && (typeof value !== "number" || !Number.isFinite(value))) {
    state.problems.push({
      code: "wrong_type",
      item,
      member: "value"
    });
    return undefined;
  }

  const read = typeof value === "string" ? value.trim() : value;
  const { importing } = state;

  if (importing === undefined) {
    return read;
  }

  if (read === "") {
    state.problems.push({
      code: "blank",
      item,
      member: "value"
    });
    return undefined;
  }

  const key = String(read);
  const firstItem = importing.firstSeen.get(key);

  if (firstItem !== undefined) {
    state.problems.push({
      code: "repeated_value",
      item,
      member: "value",
      value: key,
      firstItem
    });
    return read;
  }

  importing.firstSeen.set(key, item);

  if (importing.rules.takenValues.has(key)) {
    state.problems.push({
      code: "taken_value",
      item,
      member: "value",
      value: key
    });
  }

  return read;
}

function readChildren(entry: Record<string, unknown>, item: OptionItemPath, state: ReadState): FieldOption[] {
  const { children } = entry;

  if (children === undefined) {
    return [];
  }

  if (state.importing?.rules.allowChildren === false) {
    if (!Array.isArray(children) || children.length > 0) {
      state.problems.push({
        code: "nesting_not_allowed",
        item,
        member: "children"
      });
    }

    return [];
  }

  return readOptionItems(children, item, state);
}

function readOptionItem(entry: unknown, item: OptionItemPath, state: ReadState): FieldOption | undefined {
  if (!isRecord(entry)) {
    state.problems.push({ code: "not_an_object", item });
    return undefined;
  }

  if (state.importing !== undefined) {
    for (const member of Object.keys(entry)) {
      if (!OPTION_MEMBERS.has(member)) {
        state.problems.push({
          code: "unknown_member",
          item,
          member
        });
      }
    }
  }

  // Every member is read before the item is judged, so one bad member never
  // hides the problems of another, children included.
  const label = readLabel(entry, item, state);
  const value = readValue(entry, item, state);
  const optional = readOptionalMembers(entry, item, state);

  return label === undefined || value === undefined
    ? undefined
    : {
        label,
        value,
        ...optional
      };
}

/**
 * The optional members as the editor stores them: a description only when it
 * has text, `disabled` only when true, `children` only when there are some.
 */
function readOptionalMembers(
  entry: Record<string, unknown>,
  item: OptionItemPath,
  state: ReadState
): Pick<FieldOption, "children" | "description" | "disabled"> {
  const optional: Pick<FieldOption, "children" | "description" | "disabled"> = {};
  const { description, disabled } = entry;

  if (disabled === true) {
    optional.disabled = true;
  } else if (disabled !== undefined && disabled !== false) {
    state.problems.push({
      code: "wrong_type",
      item,
      member: "disabled"
    });
  }

  if (typeof description === "string") {
    const text = description.trim();

    if (text.length > 0) {
      optional.description = text;
    }
  } else if (description !== undefined) {
    state.problems.push({
      code: "wrong_type",
      item,
      member: "description"
    });
  }

  const children = readChildren(entry, item, state);

  if (children.length > 0) {
    optional.children = children;
  }

  return optional;
}

/**
 * Check a stored option list (a static source in a schema) against the
 * {@link FieldOption} type: an array of objects with a string `label`, a
 * string or finite number `value`, and an optional boolean `disabled`, string
 * `description` and nested `children` list.
 */
export function findOptionListProblems(raw: unknown): OptionListProblem[] {
  const state: ReadState = { problems: [] };

  readOptionItems(raw, [], state);

  return state.problems;
}

/**
 * Read an option list entered fresh, such as a pasted JSON array. Beyond the
 * {@link FieldOption} type it must hold at least one item, with no blank label
 * or value, no member the type does not declare, no value repeated or already
 * taken, and no nesting unless allowed. What it yields is normalized as the
 * editor stores options: labels, values and descriptions trimmed, an empty
 * description, `disabled: false` and empty `children` dropped.
 */
export function importOptionList(raw: unknown, rules: OptionImportRules): OptionImportResult {
  if (Array.isArray(raw) && raw.length === 0) {
    return { ok: false, problems: [{ code: "empty_list", item: [] }] };
  }

  const state: ReadState = {
    problems: [],
    importing: { rules, firstSeen: new Map() }
  };
  const options = readOptionItems(raw, [], state);

  return state.problems.length > 0 ? { ok: false, problems: state.problems } : { ok: true, options };
}

/**
 * The issue path of a problem in the option list found at `base`, in the
 * schema validator's notation (`…options[1].children[0].label`).
 */
export function optionProblemPath(base: string, problem: OptionListProblem): string {
  const items = problem.item.map((index, depth) => depth === 0 ? `[${index}]` : `.children[${index}]`).join("");
  const member = "member" in problem && problem.member !== undefined ? `.${problem.member}` : "";

  return `${base}${items}${member}`;
}

const EXPECTED_TYPE: Record<ScalarMember, string> = {
  label: "文字",
  value: "文字或数字",
  disabled: "true 或 false",
  description: "文字"
};

/**
 * An item's place as a person counts it: `第 2 项 › 第 1 个子项`.
 */
function describeItem(item: OptionItemPath): string {
  return item.map((index, depth) => depth === 0 ? `第 ${index + 1} 项` : `第 ${index + 1} 个子项`).join(" › ");
}

/**
 * The zh-CN sentence for a problem, naming members by the keys the list is
 * written with.
 */
export function describeOptionListProblem(problem: OptionListProblem): string {
  const place = describeItem(problem.item);

  switch (problem.code) {
    case "not_a_list": {
      return problem.member === undefined ? "选项列表须为数组，每项是一个选项对象" : `${place}的 children 须为数组`;
    }

    case "not_an_object": {
      return `${place}须为对象，包含 label 和 value`;
    }

    case "missing": {
      return `${place}缺少 ${problem.member}`;
    }

    case "wrong_type": {
      return `${place}的 ${problem.member} 须为${EXPECTED_TYPE[problem.member]}`;
    }

    case "empty_list": {
      return "数组为空，没有可导入的选项";
    }

    case "blank": {
      return `${place}的 ${problem.member} 不能为空`;
    }

    case "nesting_not_allowed": {
      return `${place}带有子项（children），这里只能是单层选项`;
    }

    case "unknown_member": {
      return `${place}含有不支持的字段 ${problem.member}`;
    }

    case "repeated_value": {
      return `${place}的 value「${problem.value}」与${describeItem(problem.firstItem)}重复`;
    }

    case "taken_value": {
      return `${place}的 value「${problem.value}」已被现有选项使用`;
    }

    default: {
      return assertNever(problem);
    }
  }
}
