import type { OptionImportRules } from "../../engine/option-list";
import type { FieldOption } from "../../types";

import { assertNever } from "../../engine/assert-never";
import { describeOptionListProblem, importOptionList } from "../../engine/option-list";
import { nextUniqueItemValue } from "../../engine/options";

/**
 * How pasted text is read: one option per line (indented into a tree where
 * the list nests), or a JSON array of option objects.
 */
export type BulkPasteFormat = "lines" | "json";

export type BulkOptionReading
  = | { ok: true; options: FieldOption[] }
    | { ok: false; problems: string[] };

/**
 * Parse newline-separated lines into flat `{ label, value }` options, trimming
 * each line and skipping blank lines. Values are minted sequentially as
 * `item_1`, `item_2`, … skipping any value already present in `existingValues`.
 */
export function parseBulkOptionLines(text: string, existingValues: ReadonlySet<string> = new Set()): FieldOption[] {
  const used = new Set(existingValues);
  const seq = { current: 1 };
  const parsed: FieldOption[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const label = rawLine.trim();

    if (label.length === 0) {
      continue;
    }

    parsed.push({ label, value: nextUniqueItemValue(used, seq) });
  }

  return parsed;
}

function measureLeadingIndent(line: string): number {
  let indent = 0;

  for (const char of line) {
    if (char === " ") {
      indent += 1;
    } else if (char === "\t") {
      indent += 2;
    } else {
      break;
    }
  }

  return indent;
}

/**
 * Parse indentation-nested lines into a hierarchical `FieldOption[]` tree.
 * Spaces (1 unit each) and tabs (2 units each) determine nesting depth relative
 * to earlier lines; blank lines are ignored, and every node receives a unique
 * `item_N` value skipping `existingValues`.
 */
export function parseIndentedOptionLines(
  text: string,
  existingValues: ReadonlySet<string> = new Set()
): FieldOption[] {
  const used = new Set(existingValues);
  const seq = { current: 1 };
  const roots: FieldOption[] = [];
  const stack: Array<{ indent: number; node: FieldOption }> = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const label = rawLine.trim();

    if (label.length === 0) {
      continue;
    }

    const indent = measureLeadingIndent(rawLine);
    const node: FieldOption = { label, value: nextUniqueItemValue(used, seq) };

    while (stack.length > 0 && stack.at(-1)!.indent >= indent) {
      stack.pop();
    }

    const parent = stack.at(-1)?.node;

    if (parent === undefined) {
      roots.push(node);
    } else {
      parent.children ??= [];
      parent.children.push(node);
    }

    stack.push({ indent, node });
  }

  return roots;
}

/**
 * V8 and SpiderMonkey end a `JSON.parse` error with `line N column M`; other
 * engines name no position, and the sentence then goes without one.
 */
const JSON_ERROR_POSITION = /line (?<line>\d+) column (?<column>\d+)/;

function describeJsonSyntaxError(error: unknown): string {
  const position = error instanceof SyntaxError ? JSON_ERROR_POSITION.exec(error.message)?.groups : undefined;

  return position === undefined
    ? "不是有效的 JSON，请检查括号、引号和逗号"
    : `不是有效的 JSON：第 ${position.line} 行第 ${position.column} 列附近有误`;
}

/**
 * Parse a pasted JSON array of option objects, held to the import bar of
 * {@link importOptionList}; every problem comes back as a sentence.
 */
export function parseBulkOptionJson(text: string, rules: OptionImportRules): BulkOptionReading {
  let raw: unknown;

  try {
    raw = JSON.parse(text);
  } catch (error) {
    return { ok: false, problems: [describeJsonSyntaxError(error)] };
  }

  const result = importOptionList(raw, rules);

  return result.ok ? result : { ok: false, problems: result.problems.map(problem => describeOptionListProblem(problem)) };
}

/**
 * Read pasted text in the format the user chose. `hierarchical` lets lines
 * indent and JSON items nest; `takenValues` are the values of the list the
 * options join, which lines skip when minting and JSON may not reuse.
 */
export function readBulkOptions(
  text: string,
  format: BulkPasteFormat,
  { hierarchical, takenValues }: { hierarchical: boolean; takenValues: ReadonlySet<string> }
): BulkOptionReading {
  switch (format) {
    case "lines": {
      return {
        ok: true,
        options: hierarchical ? parseIndentedOptionLines(text, takenValues) : parseBulkOptionLines(text, takenValues)
      };
    }

    case "json": {
      return parseBulkOptionJson(text, { allowChildren: hierarchical, takenValues });
    }

    default: {
      return assertNever(format);
    }
  }
}
