import type { ReactElement } from "react";

import type { FieldOption } from "../../types";
import type { BulkPasteFormat } from "./option-bulk-input";

import { css } from "@emotion/react";
import { Button, globalCssVars, Input, Segmented } from "@vef-framework-react/components";
import { useState } from "react";

import { collectOptionValues } from "../../engine/options";
import { readBulkOptions } from "./option-bulk-input";

const panelCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: 10,
  borderRadius: globalCssVars.borderRadius,
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  background: globalCssVars.colorFillQuaternary
});

const hintCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary,
  lineHeight: 1.4
});

const problemsCss = css({
  maxHeight: 120,
  margin: 0,
  paddingLeft: 18,
  overflowY: "auto",
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorErrorText,
  lineHeight: 1.5,
  wordBreak: "break-word"
});

const actionsCss = css({
  display: "flex",
  justifyContent: "flex-end",
  gap: 8
});

/**
 * Whether the imported options join the list or take its place.
 */
export type BulkPasteMode = "append" | "replace";

const FORMAT_OPTIONS: Array<{ value: BulkPasteFormat; label: string }> = [
  { value: "lines", label: "逐行" },
  { value: "json", label: "JSON" }
];

interface FormatCopy {
  hint: string;
  placeholder: string;
}

/**
 * What each format asks for, flat and where the list nests.
 */
const FORMAT_COPY: Record<BulkPasteFormat, Record<"flat" | "nested", FormatCopy>> = {
  lines: {
    flat: {
      hint: "每行一项，空行自动忽略；系统将自动生成唯一值",
      placeholder: "例如：\n第一项\n第二项\n第三项"
    },
    nested: {
      hint: "每行一项，用空格或 Tab 缩进表示层级；空行自动忽略，系统将自动生成唯一值",
      placeholder: "例如：\n华东\n  上海\n  杭州\n华北\n  北京"
    }
  },
  json: {
    flat: {
      hint: "选项数组，每项含 label 和 value，可选 description、disabled",
      placeholder: "例如：\n[\n  { \"label\": \"第一项\", \"value\": \"a\" },\n  { \"label\": \"第二项\", \"value\": \"b\", \"disabled\": true }\n]"
    },
    nested: {
      hint: "选项数组，每项含 label 和 value，可选 description、disabled，children 放子项",
      placeholder: "例如：\n[\n  {\n    \"label\": \"华东\",\n    \"value\": \"east\",\n    \"children\": [{ \"label\": \"上海\", \"value\": \"sh\" }]\n  }\n]"
    }
  }
};

export interface OptionBulkPasteProps {
  /**
   * The list being edited: whether 追加 is offered, and the values an
   * appended paste must not reuse.
   */
  options: readonly FieldOption[];
  /**
   * Whether the list nests, so lines may indent and JSON items carry
   * `children`.
   */
  hierarchical: boolean;
  onCancel: () => void;
  onImport: (options: FieldOption[], mode: BulkPasteMode) => void;
}

/**
 * The 批量粘贴 panel of an option list: the user picks the format the text is
 * written in rather than having it guessed, so a line that opens with `[` stays
 * a line. A paste that cannot be imported lists every problem and imports
 * nothing; editing the text or switching the format clears them.
 */
export function OptionBulkPaste({
  hierarchical,
  onCancel,
  onImport,
  options
}: OptionBulkPasteProps): ReactElement {
  const [format, setFormat] = useState<BulkPasteFormat>("lines");
  const [text, setText] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const copy = FORMAT_COPY[format][hierarchical ? "nested" : "flat"];
  const blank = text.trim().length === 0;
  const canAppend = options.length > 0;

  const submit = (mode: BulkPasteMode): void => {
    const reading = readBulkOptions(text, format, {
      hierarchical,
      takenValues: mode === "append" ? collectOptionValues(options) : new Set()
    });

    if (reading.ok) {
      onImport(reading.options, mode);
    } else {
      setProblems(reading.problems);
    }
  };

  return (
    <div css={panelCss}>
      <Segmented<BulkPasteFormat>
        block
        options={FORMAT_OPTIONS}
        size="small"
        value={format}
        onChange={next => {
          setFormat(next);
          setProblems([]);
        }}
      />

      <span css={hintCss}>{copy.hint}</span>

      <Input.TextArea
        aria-invalid={problems.length > 0}
        aria-label="批量粘贴内容"
        autoSize={{ minRows: 4, maxRows: 10 }}
        placeholder={copy.placeholder}
        spellCheck={false}
        status={problems.length > 0 ? "error" : undefined}
        value={text}
        onChange={event => {
          setText(event.target.value);
          setProblems([]);
        }}
      />

      {problems.length > 0
        ? (
            <ul css={problemsCss} role="alert">
              {problems.map(problem => <li key={problem}>{problem}</li>)}
            </ul>
          )
        : null}

      <div css={actionsCss}>
        <Button size="small" onClick={onCancel}>
          取消
        </Button>

        {canAppend
          ? (
              <Button disabled={blank} size="small" onClick={() => submit("append")}>
                追加
              </Button>
            )
          : null}

        <Button disabled={blank} size="small" type="primary" onClick={() => submit("replace")}>
          {canAppend ? "替换全部" : "导入"}
        </Button>
      </div>
    </div>
  );
}
