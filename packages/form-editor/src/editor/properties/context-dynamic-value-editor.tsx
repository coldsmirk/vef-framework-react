import type { ReactElement } from "react";

import type { DynamicValue, LinkageContextSource } from "../../types";
import type { ReferenceScope } from "./reference-scope";
import type { PrimitiveLiteralType } from "./typed-literal-input";

import { useMemo } from "react";

import { DynamicValueEditor } from "./dynamic-value-editor";
import { ReferenceScopeProvider } from "./reference-scope";

/**
 * Props for {@link ContextDynamicValueEditor}.
 */
export interface ContextDynamicValueEditorProps {
  /**
   * Current dynamic value (`literal`, `reference`, or `expression`).
   */
  value: DynamicValue;
  /**
   * The context properties a reference can pick — the same declarations the
   * form designer takes as `contextSources`, so a value set here reads what the
   * form will hold. A stored path none of them names stays visible, marked as
   * unrecognized.
   */
  contextSources: readonly LinkageContextSource[];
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
   * Placeholder for the reference picker.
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
 * The form designer's {@link DynamicValue} editor for a surface outside any
 * form, such as the form API catalog manager: with no fields, variables or
 * steps to read, a reference picks one of the declared context properties. It
 * needs no `FormEditorStore`.
 */
export function ContextDynamicValueEditor({
  contextSources,
  expressionPlaceholder = "JavaScript 表达式，如 $applicant.departmentId || 'root'",
  literalPlaceholder = "默认字面量值",
  literalType,
  onChange,
  referencePlaceholder,
  value
}: ContextDynamicValueEditorProps): ReactElement {
  const scope = useMemo<ReferenceScope>(() => {
    return {
      fieldOptions: [],
      variables: [],
      contextSources
    };
  }, [contextSources]);

  return (
    <ReferenceScopeProvider value={scope}>
      <DynamicValueEditor
        expressionPlaceholder={expressionPlaceholder}
        literalPlaceholder={literalPlaceholder}
        literalType={literalType}
        referencePlaceholder={referencePlaceholder}
        value={value}
        onChange={onChange}
      />
    </ReferenceScopeProvider>
  );
}
