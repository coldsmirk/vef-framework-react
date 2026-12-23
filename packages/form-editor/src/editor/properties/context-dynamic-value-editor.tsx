import type { ReactElement } from "react";

import type { ContextReferenceRoot } from "../../engine/linkage/scope";
import type { DynamicValue } from "../../types";
import type { PrimitiveLiteralType } from "./typed-literal-input";

import { css } from "@emotion/react";
import { globalCssVars, Input, SearchableSelect } from "@vef-framework-react/components";
import { useState } from "react";

import {
  CONTEXT_REFERENCE_ROOTS,
  isContextReferenceRoot,
  isValidContextReferencePath
} from "../../engine/linkage/scope";
import { DynamicValueEditor } from "./dynamic-value-editor";

const ROOT_LABELS: Record<ContextReferenceRoot, string> = {
  $user: "$user（当前用户）",
  $applicant: "$applicant（发起人）",
  $globals: "$globals（全局变量）",
  $node: "$node（当前节点）"
};

const ROOT_OPTIONS = CONTEXT_REFERENCE_ROOTS.map(root => {
  return {
    value: root,
    label: ROOT_LABELS[root]
  };
});

const referenceStackCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 4,
  minWidth: 0
});

const referenceRowCss = css({
  display: "flex",
  alignItems: "center",
  gap: 6,
  minWidth: 0
});

const rootSelectStyle = { width: 184, flexShrink: 0 } as const;

const pathInputCss = css({
  flex: 1,
  minWidth: 0
});

const warningHintCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorWarningText,
  lineHeight: 1.4
});

interface ParsedReferenceInput {
  root: ContextReferenceRoot;
  memberPath: string;
  invalidRoot: boolean;
}

function splitContextPath(path: string, fallbackRoot: ContextReferenceRoot): ParsedReferenceInput {
  if (path.length === 0) {
    return {
      root: fallbackRoot,
      memberPath: "",
      invalidRoot: false
    };
  }

  const dotIndex = path.indexOf(".");
  const candidateRoot = dotIndex === -1 ? path : path.slice(0, dotIndex);

  if (isContextReferenceRoot(candidateRoot)) {
    return {
      root: candidateRoot,
      memberPath: dotIndex === -1 ? "" : path.slice(dotIndex + 1),
      invalidRoot: false
    };
  }

  return {
    root: fallbackRoot,
    memberPath: path,
    invalidRoot: true
  };
}

interface ContextReferenceInputProps {
  value: string;
  placeholder?: string;
  onChange: (path: string) => void;
}

function ContextReferenceInput({
  onChange,
  placeholder = "属性路径，如 departmentId",
  value
}: ContextReferenceInputProps): ReactElement {
  const [fallbackRoot, setFallbackRoot] = useState<ContextReferenceRoot>("$user");
  const parsed = splitContextPath(value, fallbackRoot);
  const hasInvalidSyntax = value.length > 0 && !isValidContextReferencePath(value);

  function handleRootChange(nextRoot: ContextReferenceRoot) {
    setFallbackRoot(nextRoot);

    if (!parsed.invalidRoot && parsed.memberPath.length > 0) {
      onChange(`${nextRoot}.${parsed.memberPath}`);
    }
  }

  function handlePathChange(raw: string) {
    const trimmed = raw.trimStart();

    if (trimmed.length === 0) {
      onChange("");
      return;
    }

    // Recognize pasted full context paths (e.g. "$applicant.departmentId") and
    // sync the root selector automatically instead of doubling the prefix.
    if (trimmed.startsWith("$")) {
      const dotIndex = trimmed.indexOf(".");
      const pastedRoot = dotIndex === -1 ? trimmed : trimmed.slice(0, dotIndex);

      if (isContextReferenceRoot(pastedRoot)) {
        setFallbackRoot(pastedRoot);
        const rest = dotIndex === -1 ? "" : trimmed.slice(dotIndex + 1).replace(/^\.+/, "");
        onChange(rest.length > 0 ? `${pastedRoot}.${rest}` : "");
        return;
      }
    }

    const cleaned = trimmed.replace(/^\.+/, "");
    onChange(cleaned.length > 0 ? `${parsed.root}.${cleaned}` : "");
  }

  return (
    <div css={referenceStackCss}>
      <div css={referenceRowCss}>
        <SearchableSelect<ContextReferenceRoot>
          aria-label="上下文根"
          options={ROOT_OPTIONS}
          popupMatchSelectWidth={196}
          style={rootSelectStyle}
          value={parsed.root}
          onChange={handleRootChange}
        />

        <Input
          aria-label="上下文属性路径"
          css={pathInputCss}
          placeholder={placeholder}
          status={hasInvalidSyntax ? "warning" : undefined}
          value={parsed.memberPath}
          onChange={event => handlePathChange(event.target.value)}
        />
      </div>

      {hasInvalidSyntax && (
        <span css={warningHintCss}>
          {parsed.invalidRoot
            ? "仅支持 $user、$applicant、$globals、$node 开头的上下文路径"
            : "请输入有效的属性路径（不含空段或空格），如 departmentId"}
        </span>
      )}
    </div>
  );
}

/**
 * Props for {@link ContextDynamicValueEditor}.
 */
export interface ContextDynamicValueEditorProps {
  /**
   * Current dynamic value (`literal`, `reference`, or `expression`).
   */
  value: DynamicValue;
  /**
   * Primitive literal input type used in `literal` mode (`"string"` by default).
   * Pass `"number"` for numeric/integer API parameters and `"boolean"` for
   * boolean parameters so JSON payloads keep native primitive types.
   */
  literalType?: PrimitiveLiteralType;
  /**
   * Placeholder for the literal value input.
   */
  literalPlaceholder?: string;
  /**
   * Placeholder for the context property path input (after the context root).
   */
  referencePlaceholder?: string;
  /**
   * Placeholder for the JavaScript expression editor.
   */
  expressionPlaceholder?: string;
  /**
   * Called whenever the mode or payload changes.
   */
  onChange: (next: DynamicValue) => void;
}

/**
 * Form-independent editor for {@link DynamicValue} supporting literals,
 * context references (`$user.*`, `$applicant.*`, `$globals.*`, `$node.*`), and
 * JavaScript expressions.
 *
 * Reuses the form designer's internal `DynamicValueEditor` without requiring a
 * `FormEditorStore` or `ReferenceScopeProvider`, making it suitable for
 * standalone configuration surfaces such as the form API catalog manager.
 */
export function ContextDynamicValueEditor({
  expressionPlaceholder = "JavaScript 表达式，如 $applicant.departmentId || 'root'",
  literalPlaceholder = "默认字面量值",
  literalType,
  onChange,
  referencePlaceholder,
  value
}: ContextDynamicValueEditorProps): ReactElement {
  return (
    <DynamicValueEditor
      expressionPlaceholder={expressionPlaceholder}
      literalPlaceholder={literalPlaceholder}
      literalType={literalType}
      referencePlaceholder={referencePlaceholder}
      renderReference={props => <ContextReferenceInput {...props} />}
      value={value}
      onChange={onChange}
    />
  );
}
