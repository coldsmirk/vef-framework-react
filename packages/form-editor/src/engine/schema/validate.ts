import type { FieldLinkage, FormSchema, FormVariable, PresentationLayer } from "../../types";
import type { DeviceRegistries, FormFieldRegistry } from "../registry/form-field-registry";
import type { ValidationIssue } from "../validation";

import { CONTAINER_TYPES, GAP_SCALES, ROW_COLS } from "../../types";
import { validateDynamicValue, validateLinkageSchema } from "../linkage";
import { findDuplicateOptionValues } from "../options";
import { REQUEST_PARAM_CHANNELS } from "../request-channels";
import { createIssue, hasErrorIssues, isRecord, isValidIdentifier, validateRemoteRequest } from "../validation";
import { isValidFixedItemValue } from "./subform";

/**
 * Result of a `validateSchema` run. `valid` is true when no issue carries
 * error severity — warning-only schemas (incomplete / dangling authoring
 * state) are valid and round-trip through export → import. `schema` is the
 * input narrowed to `FormSchema` whenever the result is valid.
 */
export interface ValidateSchemaResult {
  valid: boolean;
  schema?: FormSchema;
  issues: ValidationIssue[];
}

/**
 * The grammar every data-binding key must satisfy. Mirrors `sanitizeKey`
 * (`engine/keys.ts`), which strips every `\W` character from user input: a key
 * that survives sanitization always matches this pattern. Dotted keys would be
 * split into deep paths by TanStack Form's value binding while submit reads a
 * flat record (silently losing data), and `/` would corrupt per-scope key
 * bucketing — so anything outside `\w` is rejected at the import boundary.
 */
const KEY_CHARSET = /^\w+$/;

/**
 * Variable names are identifier-shaped (no digit lead): expressions address
 * them as `$vars.<name>`, and `$vars.123` is unparseable. Field keys stay on
 * the looser {@link KEY_CHARSET} — they are record-accessed, never dotted
 * from a literal. Delegates to {@link isValidIdentifier} so variable names and
 * step outputs share one grammar; the store's rename guard imports this so a
 * rename can never mint a declaration the import boundary would reject.
 */
export function isValidVariableName(name: string): boolean {
  return isValidIdentifier(name);
}

/**
 * Allowed `FormVariable.type` values, typed as a complete record so a union
 * change forces an update here (the `CONTAINER_TYPE_TABLE` pattern).
 */
const VARIABLE_TYPE_TABLE: Record<FormVariable["type"], true> = {
  string: true,
  number: true,
  boolean: true,
  json: true
};

const VARIABLE_TYPES: ReadonlySet<string> = new Set(Object.keys(VARIABLE_TYPE_TABLE));

interface Ctx {
  issues: ValidationIssue[];
  registry: FormFieldRegistry;
  /**
   * All node ids seen so far — ids are globally unique across the tree.
   */
  seenIds: Set<string>;
  /**
   * Data-binding keys grouped by value scope (subform keys join with "/").
   */
  keysByScope: Map<string, Set<string>>;
  /**
   * Declared form-global data source ids (`schema.dataSources`), for resolving
   * field-level `ref` option sources.
   */
  dataSourceIds: ReadonlySet<string>;
  /**
   * Well-formed form-global data source records keyed by id, so fixed-row
   * subforms referencing a global static source can validate its items.
   */
  dataSourcesById: ReadonlyMap<string, Record<string, unknown>>;
  /**
   * Inline remote option-source requests queued during the structural walk and
   * validated once `keysByScope` has collected every sibling key in each scope.
   */
  pendingRemoteParams: PendingRemoteOptionParams[];
}

/**
 * Defensive runtime check for an externally-supplied schema (JSON pasted into
 * the import dialog, or an API payload). The editor's own mutators always
 * produce well-formed trees; this is the boundary that protects the store and
 * renderer from malformed input.
 *
 * The type system already forbids the tree-grammar illegal state (a leaf with
 * children). This guard covers what the types can't: the data envelope
 * (variables / data sources), per-presentation id uniqueness, per-scope key
 * uniqueness and key grammar, span range, known field types, keyed/non-keyed
 * consistency, option-source shapes, and linkage. Each device presentation is
 * checked against its own registry; the pc and mobile trees keep independent
 * id / key namespaces.
 */
export function validateSchema(candidate: unknown, registries: DeviceRegistries): ValidateSchemaResult {
  if (!isRecord(candidate)) {
    return { valid: false, issues: [createIssue("", "schema_not_object")] };
  }

  const issues: ValidationIssue[] = [];
  const schema = candidate as Partial<FormSchema>;

  if (typeof schema.id !== "string" || schema.id.length === 0) {
    issues.push(createIssue("id", "id_required"));
  }

  if (schema.version !== 2) {
    issues.push(createIssue("version", "version_unsupported"));
  }

  validateVariables(schema.variables, issues);

  const { dataSourceIds, dataSourcesById } = validateDataSources(schema.dataSources, issues);

  const { presentations } = schema;

  if (!isRecord(presentations)) {
    issues.push(createIssue("presentations", "presentation_not_object"));
    return { valid: false, issues };
  }

  // The form-level linkage is shared, so it rides with the pc tree (validated
  // against its root keyed nodes); the mobile tree is validated structurally on
  // its own.
  validatePresentation({
    dataSourceIds,
    dataSourcesById,
    formLinkage: schema.linkage,
    issues,
    layer: presentations.pc,
    registry: registries.pc,
    where: "presentations.pc"
  });

  if (presentations.mobile !== undefined) {
    validatePresentation({
      dataSourceIds,
      dataSourcesById,
      formLinkage: undefined,
      issues,
      layer: presentations.mobile,
      registry: registries.mobile,
      where: "presentations.mobile"
    });
  }

  const valid = !hasErrorIssues(issues);

  return {
    valid,
    ...valid && { schema: schema as FormSchema },
    issues
  };
}

/**
 * `schema.variables` must be an array of plain objects, each carrying a
 * non-empty `id`, an identifier `name` (the `$vars` access key — `\w+` only),
 * and a known `type`, with names unique across the form. A malformed entry
 * would crash `deriveEvaluationVariables` or silently shadow another variable.
 */
function validateVariables(variables: unknown, issues: ValidationIssue[]): void {
  if (variables === undefined) {
    return;
  }

  if (!Array.isArray(variables)) {
    issues.push(createIssue("variables", "variables_invalid"));
    return;
  }

  const entries: unknown[] = variables;
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const [index, entry] of entries.entries()) {
    const where = `variables[${index}]`;

    if (!isRecord(entry)) {
      issues.push(createIssue(where, "variables_invalid"));
      continue;
    }

    // Ids must be unique: the variables panel edits and removes by id, so a
    // duplicate id silently aliases two declarations onto one row (the
    // structurally-parallel data-source validator enforces the same).
    if (typeof entry.id !== "string" || entry.id.length === 0 || seenIds.has(entry.id)) {
      issues.push(createIssue(`${where}.id`, "variables_invalid"));
    } else {
      seenIds.add(entry.id);
    }

    if (typeof entry.name !== "string" || !isValidVariableName(entry.name) || seenNames.has(entry.name)) {
      issues.push(createIssue(`${where}.name`, "variables_invalid"));
    } else {
      seenNames.add(entry.name);
    }

    if (typeof entry.type !== "string" || !VARIABLE_TYPES.has(entry.type)) {
      issues.push(createIssue(`${where}.type`, "variables_invalid"));
    }
  }
}

/**
 * `schema.dataSources` must be an array of plain objects with unique non-empty
 * string ids, a string name, and a valid per-kind payload (`static` options or
 * a `remote` request). Returns every well-formed id seen — even from entries
 * with other problems — so `ref` option sources resolve as leniently as
 * possible while the issues still surface.
 */
function validateDataSources(
  dataSources: unknown,
  issues: ValidationIssue[]
): { dataSourceIds: ReadonlySet<string>; dataSourcesById: ReadonlyMap<string, Record<string, unknown>> } {
  const ids = new Set<string>();
  const byId = new Map<string, Record<string, unknown>>();

  if (dataSources === undefined) {
    return { dataSourceIds: ids, dataSourcesById: byId };
  }

  if (!Array.isArray(dataSources)) {
    issues.push(createIssue("dataSources", "data_sources_invalid"));
    return { dataSourceIds: ids, dataSourcesById: byId };
  }

  const entries: unknown[] = dataSources;

  for (const [index, entry] of entries.entries()) {
    const where = `dataSources[${index}]`;

    if (!isRecord(entry)) {
      issues.push(createIssue(where, "data_sources_invalid"));
      continue;
    }

    if (typeof entry.id !== "string" || entry.id.length === 0 || ids.has(entry.id)) {
      issues.push(createIssue(`${where}.id`, "data_sources_invalid"));
    } else {
      ids.add(entry.id);
      byId.set(entry.id, entry);
    }

    if (typeof entry.name !== "string") {
      issues.push(createIssue(`${where}.name`, "data_sources_invalid"));
    }

    validateDataSourcePayload(entry, where, issues);
  }

  return { dataSourceIds: ids, dataSourcesById: byId };
}

function validateDataSourcePayload(entry: Record<string, unknown>, where: string, issues: ValidationIssue[]): void {
  switch (entry.kind) {
    case "static": {
      validateOptionList(entry.options, `${where}.options`, "data_sources_invalid", issues);
      return;
    }

    case "remote": {
      issues.push(...validateRemoteRequest(entry.request, `${where}.request`));
      validateRemoteOptionParams(entry.request, `${where}.request`, undefined, issues);
      validateOptionMapping(entry.mapping, `${where}.mapping`, "data_sources_invalid", issues);
      return;
    }

    default: {
      issues.push(createIssue(`${where}.kind`, "data_sources_invalid"));
    }
  }
}

/**
 * A static option list (optionally hierarchical): an array of plain
 * `{ label, value, disabled?, description?, children? }` objects with a string
 * label and a string / number value. Shared by the form-global static data
 * source and a field's inline static source (which differ only in the issue
 * code they report under).
 */
function validateOptionList(
  options: unknown,
  where: string,
  code: "data_source_invalid" | "data_sources_invalid",
  issues: ValidationIssue[]
): void {
  if (!Array.isArray(options)) {
    issues.push(createIssue(where, code));
    return;
  }

  const entries: unknown[] = options;

  for (const [index, option] of entries.entries()) {
    const itemWhere = `${where}[${index}]`;

    if (!isRecord(option)
      || typeof option.label !== "string"
      || (typeof option.value !== "string" && typeof option.value !== "number")) {
      issues.push(createIssue(itemWhere, code));
      continue;
    }

    if (option.disabled !== undefined && typeof option.disabled !== "boolean") {
      issues.push(createIssue(`${itemWhere}.disabled`, code));
    }

    if (option.description !== undefined && typeof option.description !== "string") {
      issues.push(createIssue(`${itemWhere}.description`, code));
    }

    if (option.children !== undefined) {
      validateOptionList(option.children, `${itemWhere}.children`, code, issues);
    }
  }
}

/**
 * Validate `request.params` and `request.meta` on a remote option source
 * (form-global data source, inline field option source, or fixed-row subform
 * source). `$steps` is forbidden here (`allowSteps: false`).
 */
function validateRemoteOptionParams(
  request: unknown,
  where: string,
  keyedNodes: ReadonlySet<string> | undefined,
  issues: ValidationIssue[]
): void {
  if (!isRecord(request)) {
    return;
  }

  for (const channel of REQUEST_PARAM_CHANNELS) {
    const entries = request[channel];

    if (!isRecord(entries)) {
      continue;
    }

    for (const [paramKey, paramValue] of Object.entries(entries)) {
      validateDynamicValue({
        allowSteps: false,
        issues,
        keyedNodes,
        value: paramValue,
        where: `${where}.${channel}.${paramKey}`
      });
    }
  }
}

interface PendingRemoteOptionParams {
  request: unknown;
  where: string;
  scopeKey: string;
}

/**
 * A `RemoteOptionMapping`, when present, must be a plain object whose declared
 * keys are strings.
 */
function validateOptionMapping(
  mapping: unknown,
  where: string,
  code: "data_source_invalid" | "data_sources_invalid",
  issues: ValidationIssue[]
): void {
  if (mapping === undefined) {
    return;
  }

  if (!isRecord(mapping)) {
    issues.push(createIssue(where, code));
    return;
  }

  for (const key of ["labelKey", "valueKey", "disabledKey", "descriptionKey", "childrenKey", "parentKey"]) {
    if (mapping[key] !== undefined && typeof mapping[key] !== "string") {
      issues.push(createIssue(`${where}.${key}`, code));
    }
  }
}

/**
 * Validate one device presentation against its registry. Each presentation owns
 * a fresh id / key namespace (the pc and mobile trees never share ids), so this
 * builds its own {@link Ctx}. Linkage runs only when the structural pass for
 * this presentation produced no errors, so its source-key resolution sees a
 * well-formed tree. `formLinkage` (the shared form-scope linkage) is passed for
 * the pc tree only, so it is not validated twice.
 */
function validatePresentation(args: {
  dataSourceIds: ReadonlySet<string>;
  dataSourcesById: ReadonlyMap<string, Record<string, unknown>>;
  formLinkage: FieldLinkage | undefined;
  issues: ValidationIssue[];
  layer: PresentationLayer | undefined;
  registry: FormFieldRegistry;
  where: string;
}): void {
  const {
    dataSourceIds,
    dataSourcesById,
    formLinkage,
    issues,
    layer,
    registry,
    where
  } = args;

  if (!isRecord(layer)) {
    issues.push(createIssue(where, "presentation_not_object"));
    return;
  }

  if (!Array.isArray(layer.children)) {
    issues.push(createIssue(`${where}.children`, "children_not_array"));
    return;
  }

  const ctx: Ctx = {
    issues,
    registry,
    seenIds: new Set(),
    keysByScope: new Map(),
    dataSourceIds,
    dataSourcesById,
    pendingRemoteParams: []
  };

  const before = issues.length;

  for (const [index, block] of layer.children.entries()) {
    validateBlock(block, `${where}.children[${index}]`, [], ctx);
  }

  for (const pending of ctx.pendingRemoteParams) {
    validateRemoteOptionParams(pending.request, pending.where, ctx.keysByScope.get(pending.scopeKey), issues);
  }

  if (!hasErrorIssues(issues.slice(before))) {
    issues.push(...validateLinkageSchema(layer, formLinkage).issues);
  }
}

function validateBlock(raw: unknown, where: string, scope: string[], ctx: Ctx): void {
  if (!isRecord(raw)) {
    ctx.issues.push(createIssue(where, "block_not_object"));
    return;
  }

  registerId(raw.id, where, ctx);
  validateSpan(raw.span, where, ctx);
  validateFlexValue(raw.flex, where, ctx);
  validateColumnWidth(raw.columnWidth, where, ctx);
  validateStackSlot(raw.stack, where, ctx);

  const { type } = raw;

  if (typeof type !== "string" || type.length === 0) {
    ctx.issues.push(createIssue(`${where}.type`, "type_required"));
    return;
  }

  switch (type) {
    case "section": {
      validateSection(raw, where, scope, ctx);
      return;
    }

    case "tabs": {
      validateTabs(raw, where, scope, ctx);
      return;
    }

    case "subform": {
      validateSubform(raw, where, scope, ctx);
      return;
    }

    case "flex": {
      validateFlex(raw, where, scope, ctx);
      return;
    }

    case "grid": {
      validateGrid(raw, where, scope, ctx);
      return;
    }

    default: {
      validateLeafField(raw, type, where, scope, ctx);
    }
  }
}

/**
 * Display-text props the renderer interpolates straight into JSX. The schema
 * is JSON-persisted, so each is a string when present — a non-string (e.g. an
 * object pasted via import) would crash React with "Objects are not valid as
 * a React child" after a "successful" import. Mirrors the section `title` /
 * tab `label` checks; covers the universal leaf props plus the presentational
 * text props (divider `title`, heading / paragraph `text`, alert `message`).
 */
const DISPLAY_TEXT_PROPS = ["label", "placeholder", "helperText", "title", "text", "message"] as const;

function validateDisplayTexts(raw: Record<string, unknown>, where: string, ctx: Ctx): void {
  for (const prop of DISPLAY_TEXT_PROPS) {
    if (raw[prop] !== undefined && typeof raw[prop] !== "string") {
      ctx.issues.push(createIssue(`${where}.${prop}`, "display_text_invalid", { prop }));
    }
  }
}

function validateLeafField(
  raw: Record<string, unknown>,
  type: string,
  where: string,
  scope: string[],
  ctx: Ctx
): void {
  if (!ctx.registry.has(type)) {
    ctx.issues.push(createIssue(`${where}.type`, "unknown_field_type", { type }));
    return;
  }

  validateDisplayTexts(raw, where, ctx);

  const looksKeyed = typeof raw.key === "string" && raw.key.length > 0;
  const definedKeyed = ctx.registry.get(type)?.config.keyed === true;

  if (definedKeyed && !looksKeyed) {
    ctx.issues.push(createIssue(`${where}.key`, "key_required", { type }));
  }

  if (looksKeyed && !definedKeyed) {
    // A non-keyed type carrying a key would be treated as value-bearing at
    // runtime (`isKeyedField` is structural), silently joining defaults/submit.
    ctx.issues.push(createIssue(`${where}.key`, "stray_key", { type }));
  } else if (looksKeyed) {
    registerKey(raw.key as string, scope, where, ctx);
  }

  validateFieldRules(raw.validate, `${where}.validate`, ctx);

  if (raw.dataSource !== undefined) {
    validateFieldOptionSource(raw.dataSource, `${where}.dataSource`, scope, ctx);
  }
}

/**
 * A selection field's inline option source: `static` carries its own option
 * list, `ref` points at a declared form-global data source (a dangling id is a
 * warning — deleting a data source after fields referenced it is legitimate
 * mid-authoring state), `remote` carries an inline request, and `codeSet`
 * names a host data dictionary (an unpicked one is a warning, like an unpicked
 * data source).
 */
function validateFieldOptionSource(source: unknown, where: string, scope: string[], ctx: Ctx): void {
  if (!isRecord(source)) {
    ctx.issues.push(createIssue(where, "data_source_invalid"));
    return;
  }

  switch (source.kind) {
    case "static": {
      validateOptionList(source.options, `${where}.options`, "data_source_invalid", ctx.issues);
      return;
    }

    case "ref": {
      const { dataSourceId } = source;

      if (typeof dataSourceId !== "string") {
        ctx.issues.push(createIssue(`${where}.dataSourceId`, "data_source_invalid"));
      } else if (dataSourceId.length === 0) {
        ctx.issues.push(createIssue(`${where}.dataSourceId`, "data_source_id_empty"));
      } else if (!ctx.dataSourceIds.has(dataSourceId)) {
        ctx.issues.push(createIssue(`${where}.dataSourceId`, "data_source_ref_unknown", { id: dataSourceId }));
      }

      return;
    }

    case "remote": {
      ctx.issues.push(...validateRemoteRequest(source.request, `${where}.request`));
      ctx.pendingRemoteParams.push({
        request: source.request,
        where: `${where}.request`,
        scopeKey: scope.join("/")
      });
      validateOptionMapping(source.mapping, `${where}.mapping`, "data_source_invalid", ctx.issues);
      return;
    }

    case "codeSet": {
      const { codeSet } = source;

      if (typeof codeSet !== "string") {
        ctx.issues.push(createIssue(`${where}.codeSet`, "data_source_invalid"));
      } else if (codeSet.trim().length === 0) {
        ctx.issues.push(createIssue(`${where}.codeSet`, "code_set_empty"));
      }

      return;
    }

    default: {
      ctx.issues.push(createIssue(`${where}.kind`, "data_source_invalid"));
    }
  }
}

/**
 * Semantic consistency of a leaf field's `validate` rules — the type system
 * forbids the wrong shapes, this guards the arithmetic the types cannot:
 * `minLength`/`min` must not exceed their `maxLength`/`max`, and `pattern` must
 * be a compilable regular expression (an uncompilable one silently passes every
 * value at runtime, where `validateFieldConstraints` swallows the `RegExp`
 * error).
 */
function validateFieldRules(validate: unknown, where: string, ctx: Ctx): void {
  if (validate === undefined) {
    return;
  }

  if (!isRecord(validate)) {
    ctx.issues.push(createIssue(where, "validate_malformed"));
    return;
  }

  const {
    max,
    maxLength,
    min,
    minLength,
    pattern
  } = validate;

  if (typeof minLength === "number" && typeof maxLength === "number" && minLength > maxLength) {
    ctx.issues.push(createIssue(`${where}.minLength`, "validate_range_invalid", { lower: "minLength", upper: "maxLength" }));
  }

  if (typeof min === "number" && typeof max === "number" && min > max) {
    ctx.issues.push(createIssue(`${where}.min`, "validate_range_invalid", { lower: "min", upper: "max" }));
  }

  if (typeof pattern === "string" && pattern.length > 0 && !isValidRegExp(pattern)) {
    ctx.issues.push(createIssue(`${where}.pattern`, "pattern_invalid"));
  }
}

function isValidRegExp(source: string): boolean {
  try {
    void new RegExp(source);
    return true;
  } catch {
    return false;
  }
}

const GAP_SCALE_SET = new Set<string>(GAP_SCALES);

/**
 * A stacking container's `gap`, when present, must be one of the `GapScale`
 * presets. Shared by the section / tabs / subform validators.
 */
function validateGapScale(value: unknown, where: string, ctx: Ctx): void {
  if (value !== undefined && !GAP_SCALE_SET.has(value as string)) {
    ctx.issues.push(createIssue(`${where}.gap`, "gap_invalid"));
  }
}

/**
 * A pure-layout container (section / tabs / flex / grid) opens no value scope
 * and must not carry a data-binding `key` — `isKeyedNode` is structural, so a
 * stray key would silently join defaults / submit / linkage targeting at
 * runtime, exactly like a stray key on a non-keyed leaf type.
 */
function rejectStrayContainerKey(raw: Record<string, unknown>, type: string, where: string, ctx: Ctx): void {
  if (typeof raw.key === "string" && raw.key.length > 0) {
    ctx.issues.push(createIssue(`${where}.key`, "stray_key_on_container", { type }));
  }
}

function validateSection(raw: Record<string, unknown>, where: string, scope: string[], ctx: Ctx): void {
  rejectStrayContainerKey(raw, "section", where, ctx);

  if (raw.variant !== "card" && raw.variant !== "collapse") {
    ctx.issues.push(createIssue(`${where}.variant`, "variant_invalid"));
  }

  if (raw.title !== undefined && typeof raw.title !== "string") {
    ctx.issues.push(createIssue(`${where}.title`, "title_invalid"));
  }

  validateGapScale(raw.gap, where, ctx);
  validateBlockList(raw.children, `${where}.children`, scope, ctx);
}

const FLEX_JUSTIFY = new Set(["start", "center", "end", "between", "around"]);
const FLEX_ALIGN = new Set(["start", "center", "end", "stretch"]);

/**
 * A flex container is pure layout (no value scope), so its body validates under
 * the same scope. Its axis options must be one of the allowed enums and `gap`
 * a non-negative integer.
 */
function validateFlex(raw: Record<string, unknown>, where: string, scope: string[], ctx: Ctx): void {
  rejectStrayContainerKey(raw, "flex", where, ctx);

  if (raw.direction !== undefined && raw.direction !== "row" && raw.direction !== "column") {
    ctx.issues.push(createIssue(`${where}.direction`, "flex_invalid"));
  }

  if (raw.justify !== undefined && !FLEX_JUSTIFY.has(raw.justify as string)) {
    ctx.issues.push(createIssue(`${where}.justify`, "flex_invalid"));
  }

  if (raw.align !== undefined && !FLEX_ALIGN.has(raw.align as string)) {
    ctx.issues.push(createIssue(`${where}.align`, "flex_invalid"));
  }

  if (raw.wrap !== undefined && typeof raw.wrap !== "boolean") {
    ctx.issues.push(createIssue(`${where}.wrap`, "flex_invalid"));
  }

  if (raw.gap !== undefined && !isNonNegativeInteger(raw.gap)) {
    ctx.issues.push(createIssue(`${where}.gap`, "gap_invalid"));
  }

  validateBlockList(raw.children, `${where}.children`, scope, ctx);
}

/**
 * A grid container is pure layout (no value scope), so its body validates under
 * the same scope. `columns` must be an integer in `1..ROW_COLS`, and the gaps
 * non-negative integers.
 */
function validateGrid(raw: Record<string, unknown>, where: string, scope: string[], ctx: Ctx): void {
  rejectStrayContainerKey(raw, "grid", where, ctx);

  if (raw.columns !== undefined
    && (typeof raw.columns !== "number" || !Number.isSafeInteger(raw.columns) || raw.columns < 1 || raw.columns > ROW_COLS)) {
    ctx.issues.push(createIssue(`${where}.columns`, "columns_invalid", { max: ROW_COLS }));
  }

  if (raw.gap !== undefined && !isNonNegativeInteger(raw.gap)) {
    ctx.issues.push(createIssue(`${where}.gap`, "gap_invalid"));
  }

  if (raw.rowGap !== undefined && !isNonNegativeInteger(raw.rowGap)) {
    ctx.issues.push(createIssue(`${where}.rowGap`, "gap_invalid"));
  }

  validateBlockList(raw.children, `${where}.children`, scope, ctx);
}

function isNonNegativeInteger(value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function validateTabs(raw: Record<string, unknown>, where: string, scope: string[], ctx: Ctx): void {
  rejectStrayContainerKey(raw, "tabs", where, ctx);
  validateGapScale(raw.gap, where, ctx);

  if (!Array.isArray(raw.tabs)) {
    ctx.issues.push(createIssue(`${where}.tabs`, "children_not_array"));
    return;
  }

  if (raw.tabs.length === 0) {
    ctx.issues.push(createIssue(`${where}.tabs`, "tabs_empty"));
    return;
  }

  const { tabs } = raw;

  for (const [index, tab] of tabs.entries()) {
    const tabWhere = `${where}.tabs[${index}]`;

    if (!isRecord(tab)) {
      ctx.issues.push(createIssue(tabWhere, "tab_malformed"));
      continue;
    }

    registerId(tab.id, tabWhere, ctx);

    if (typeof tab.label !== "string") {
      ctx.issues.push(createIssue(`${tabWhere}.label`, "tab_malformed"));
    }

    validateBlockList(tab.children, `${tabWhere}.children`, scope, ctx);
  }
}

function validateSubform(raw: Record<string, unknown>, where: string, scope: string[], ctx: Ctx): void {
  // `variant` is the subform's presentation discriminant and is required —
  // reported (like the section variant) rather than silently rewritten: this
  // validator is a pure read used by live diagnostic surfaces, never a
  // normalizer.
  if (raw.variant !== "table" && raw.variant !== "stack") {
    ctx.issues.push(createIssue(`${where}.variant`, "subform_variant_invalid"));
  }

  const hasKey = typeof raw.key === "string" && raw.key.length > 0;

  if (hasKey) {
    registerKey(raw.key as string, scope, where, ctx);
  } else {
    ctx.issues.push(createIssue(`${where}.key`, "key_required", { type: "subform" }));
  }

  validateGapScale(raw.gap, where, ctx);

  // The template opens a new value scope under the subform's key. Validate
  // `rows` BEFORE `template` so fixed-row `item.key` (and `group.key`) claim
  // their slots in the inner scope and any colliding template field raises
  // `duplicate_key`.
  const inner = hasKey ? [...scope, raw.key as string] : scope;

  validateSubformRows(raw.rows, `${where}.rows`, scope, inner, ctx);
  validateBlockList(raw.template, `${where}.template`, inner, ctx);

  // The table variant edits each template field as a column, so its template
  // must be flat binding fields — flag containers and non-keyed presentation /
  // action blocks. A warning, not an error: the renderer skips an invalid block
  // rather than breaking.
  if (raw.variant === "table" && Array.isArray(raw.template)) {
    for (const [index, block] of raw.template.entries()) {
      const type = isRecord(block) ? block.type : undefined;
      const isContainer = typeof type === "string" && (CONTAINER_TYPES as readonly string[]).includes(type);
      const isKeyed = isRecord(block) && typeof block.key === "string" && block.key.length > 0;

      if (isContainer || !isKeyed) {
        ctx.issues.push(createIssue(`${where}.template[${index}]`, "subform_table_column"));
      }
    }
  }
}

function validateSubformRows(rows: unknown, where: string, outerScope: string[], innerScope: string[], ctx: Ctx): void {
  if (rows === undefined) {
    return;
  }

  if (!isRecord(rows)) {
    ctx.issues.push(createIssue(where, "subform_rows_invalid"));
    return;
  }

  if (rows.mode === "dynamic") {
    if (rows.min !== undefined && !isNonNegativeInteger(rows.min)) {
      ctx.issues.push(createIssue(`${where}.min`, "rows_bound_invalid"));
    }

    if (rows.max !== undefined && !isNonNegativeInteger(rows.max)) {
      ctx.issues.push(createIssue(`${where}.max`, "rows_bound_invalid"));
    }

    if (typeof rows.min === "number" && typeof rows.max === "number" && rows.min > rows.max) {
      ctx.issues.push(createIssue(`${where}.min`, "rows_bound_invalid"));
    }

    if (rows.addLabel !== undefined && typeof rows.addLabel !== "string") {
      ctx.issues.push(createIssue(`${where}.addLabel`, "display_text_invalid", { prop: "addLabel" }));
    }

    return;
  }

  if (rows.mode !== "fixed") {
    ctx.issues.push(createIssue(`${where}.mode`, "subform_rows_invalid"));
    return;
  }

  validateFixedRowItemColumn(rows.item, `${where}.item`, innerScope, ctx);

  if (rows.required !== undefined && typeof rows.required !== "boolean") {
    ctx.issues.push(createIssue(`${where}.required`, "subform_rows_invalid"));
  }

  validateFixedRowSource(rows.rowSource, `${where}.rowSource`, outerScope, innerScope, ctx);
}

function validatePositiveWidth(value: unknown, where: string, ctx: Ctx): void {
  if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value) || value <= 0)) {
    ctx.issues.push(createIssue(where, "column_width_invalid"));
  }
}

function validateFixedRowItemColumn(item: unknown, where: string, innerScope: string[], ctx: Ctx): void {
  if (!isRecord(item)) {
    ctx.issues.push(createIssue(where, "subform_rows_invalid"));
    return;
  }

  if (typeof item.key === "string" && item.key.length > 0) {
    registerKeyAtPath(item.key, innerScope, `${where}.key`, ctx);
  } else {
    ctx.issues.push(createIssue(`${where}.key`, "key_required", { type: "subform" }));
  }

  if (item.title !== undefined && typeof item.title !== "string") {
    ctx.issues.push(createIssue(`${where}.title`, "display_text_invalid", { prop: "title" }));
  }

  validatePositiveWidth(item.width, `${where}.width`, ctx);
}

function validateFixedRowGroupColumn(group: unknown, where: string, innerScope: string[], ctx: Ctx): void {
  if (!isRecord(group)) {
    ctx.issues.push(createIssue(where, "subform_rows_invalid"));
    return;
  }

  if (typeof group.key === "string" && group.key.length > 0) {
    registerKeyAtPath(group.key, innerScope, `${where}.key`, ctx);
  } else {
    ctx.issues.push(createIssue(`${where}.key`, "key_required", { type: "subform" }));
  }

  if (!isRecord(group.display)) {
    ctx.issues.push(createIssue(`${where}.display`, "subform_fixed_group_display_invalid"));
    return;
  }

  if (group.display.kind === "row") {
    return;
  }

  if (group.display.kind !== "column") {
    ctx.issues.push(createIssue(`${where}.display`, "subform_fixed_group_display_invalid"));
    return;
  }

  if (group.display.title !== undefined && typeof group.display.title !== "string") {
    ctx.issues.push(createIssue(`${where}.display.title`, "display_text_invalid", { prop: "title" }));
  }

  validatePositiveWidth(group.display.width, `${where}.display.width`, ctx);
}

function validateFixedRowSource(
  rowSource: unknown,
  where: string,
  outerScope: string[],
  innerScope: string[],
  ctx: Ctx
): void {
  if (!isRecord(rowSource)) {
    ctx.issues.push(createIssue(where, "subform_fixed_source_required"));
    return;
  }

  switch (rowSource.kind) {
    case "single": {
      if (rowSource.dataSource === undefined) {
        ctx.issues.push(createIssue(`${where}.dataSource`, "subform_fixed_source_required"));
        return;
      }

      validateFieldOptionSource(rowSource.dataSource, `${where}.dataSource`, outerScope, ctx);
      validateFixedRowStaticItems(rowSource.dataSource, `${where}.dataSource`, ctx);
      return;
    }

    case "grouped": {
      validateFixedRowGroupColumn(rowSource.group, `${where}.group`, innerScope, ctx);
      validateFixedRowGroups(rowSource.groups, `${where}.groups`, outerScope, ctx);
      return;
    }

    default: {
      ctx.issues.push(createIssue(`${where}.kind`, "subform_fixed_source_kind_invalid"));
    }
  }
}

function validateFixedRowGroups(groups: unknown, where: string, outerScope: string[], ctx: Ctx): void {
  if (!Array.isArray(groups)) {
    ctx.issues.push(createIssue(where, "subform_rows_invalid"));
    return;
  }

  if (groups.length === 0) {
    ctx.issues.push(createIssue(where, "subform_fixed_groups_empty"));
    return;
  }

  const seenValues = new Set<string>();

  for (const [index, group] of groups.entries()) {
    const groupWhere = `${where}[${index}]`;

    if (!isRecord(group)) {
      ctx.issues.push(createIssue(groupWhere, "subform_rows_invalid"));
      continue;
    }

    if (typeof group.value !== "string" || group.value.trim().length === 0) {
      ctx.issues.push(createIssue(`${groupWhere}.value`, "subform_fixed_group_value_empty"));
    } else {
      const trimmedValue = group.value.trim();

      if (seenValues.has(trimmedValue)) {
        ctx.issues.push(createIssue(`${groupWhere}.value`, "subform_fixed_group_value_duplicate", { value: trimmedValue }));
      } else {
        seenValues.add(trimmedValue);
      }
    }

    if (typeof group.label !== "string" || group.label.trim().length === 0) {
      ctx.issues.push(createIssue(`${groupWhere}.label`, "subform_fixed_group_label_empty"));
    }

    if (group.dataSource === undefined) {
      ctx.issues.push(createIssue(`${groupWhere}.dataSource`, "subform_fixed_source_required"));
      continue;
    }

    validateFieldOptionSource(group.dataSource, `${groupWhere}.dataSource`, outerScope, ctx);
    validateFixedRowStaticItems(group.dataSource, `${groupWhere}.dataSource`, ctx);
  }
}

/**
 * Fixed-row tables backed by static items (inline or via a `ref` to a
 * form-global static source) must list at least one item with non-empty,
 * unique values — an empty list yields zero rows and duplicate values make
 * row identity ambiguous.
 */
function validateFixedRowStaticItems(source: unknown, where: string, ctx: Ctx): void {
  if (!isRecord(source)) {
    return;
  }

  let options: unknown;
  let optionsPath = `${where}.options`;

  if (source.kind === "static") {
    options = source.options;
  } else if (source.kind === "ref" && typeof source.dataSourceId === "string") {
    const referenced = ctx.dataSourcesById.get(source.dataSourceId);

    if (referenced?.kind !== "static") {
      return;
    }

    options = referenced.options;
    optionsPath = `${where}.dataSourceId`;
  } else {
    return;
  }

  if (!Array.isArray(options)) {
    return;
  }

  if (options.length === 0) {
    ctx.issues.push(createIssue(optionsPath, "subform_fixed_static_empty"));
    return;
  }

  const validOptions: Array<{ label: string; value: string | number }> = [];

  for (const [index, entry] of options.entries()) {
    if (!isRecord(entry) || typeof entry.label !== "string" || (typeof entry.value !== "string" && typeof entry.value !== "number")) {
      continue;
    }

    if (!isValidFixedItemValue(entry.value)) {
      ctx.issues.push(createIssue(`${optionsPath}[${index}]`, "subform_fixed_item_value_empty"));
      continue;
    }

    validOptions.push({ label: entry.label, value: entry.value });
  }

  const duplicates = findDuplicateOptionValues(validOptions);

  if (duplicates.length > 0) {
    ctx.issues.push(createIssue(optionsPath, "subform_fixed_duplicate_value", { values: duplicates.join("、") }));
  }
}

function validateBlockList(raw: unknown, where: string, scope: string[], ctx: Ctx): void {
  if (!Array.isArray(raw)) {
    ctx.issues.push(createIssue(where, "children_not_array"));
    return;
  }

  const blocks: unknown[] = raw;

  for (const [index, block] of blocks.entries()) {
    validateBlock(block, `${where}[${index}]`, scope, ctx);
  }
}

function registerId(id: unknown, where: string, ctx: Ctx): void {
  if (typeof id !== "string" || id.length === 0) {
    ctx.issues.push(createIssue(`${where}.id`, "id_required"));
    return;
  }

  if (ctx.seenIds.has(id)) {
    ctx.issues.push(createIssue(`${where}.id`, "duplicate_id", { id }));
    return;
  }

  ctx.seenIds.add(id);
}

function registerKey(key: string, scope: string[], where: string, ctx: Ctx): void {
  registerKeyAtPath(key, scope, `${where}.key`, ctx);
}

function registerKeyAtPath(key: string, scope: string[], keyPath: string, ctx: Ctx): void {
  if (!KEY_CHARSET.test(key)) {
    ctx.issues.push(createIssue(keyPath, "key_invalid_charset", { key }));
  }

  const scopeKey = scope.join("/");
  const used = ctx.keysByScope.get(scopeKey) ?? new Set<string>();

  if (used.has(key)) {
    ctx.issues.push(createIssue(keyPath, "duplicate_key", { key }));
  } else {
    used.add(key);
  }

  ctx.keysByScope.set(scopeKey, used);
}

function validateSpan(span: unknown, where: string, ctx: Ctx): void {
  if (span === undefined) {
    return;
  }

  if (typeof span !== "number" || !Number.isSafeInteger(span) || span < 1 || span > ROW_COLS) {
    ctx.issues.push(createIssue(`${where}.span`, "span_invalid", { max: ROW_COLS }));
  }
}

/**
 * A block's per-slot flex sizing (used inside a flex container). When present it
 * must be an object whose `grow` / `shrink` are non-negative numbers and `basis`
 * a string. Honored only under a flex parent; a stray value elsewhere is inert.
 */
function validateFlexValue(flex: unknown, where: string, ctx: Ctx): void {
  if (flex === undefined) {
    return;
  }

  if (!isRecord(flex)) {
    ctx.issues.push(createIssue(`${where}.flex`, "flex_invalid"));
    return;
  }

  if (flex.grow !== undefined && (typeof flex.grow !== "number" || flex.grow < 0)) {
    ctx.issues.push(createIssue(`${where}.flex.grow`, "flex_invalid"));
  }

  if (flex.shrink !== undefined && (typeof flex.shrink !== "number" || flex.shrink < 0)) {
    ctx.issues.push(createIssue(`${where}.flex.shrink`, "flex_invalid"));
  }

  if (flex.basis !== undefined && typeof flex.basis !== "string") {
    ctx.issues.push(createIssue(`${where}.flex.basis`, "flex_invalid"));
  }
}

function isCssLengthValue(length: unknown, minValue: number): boolean {
  return isRecord(length)
    && typeof length.value === "number"
    && Number.isFinite(length.value)
    && length.value >= minValue
    && (length.unit === "px" || length.unit === "%");
}

// `width` / `maxWidth` must be positive (a zero box collapses the block, as the
// columnWidth gate already enforces); `minWidth` of 0 is the CSS default.
const STACK_LENGTH_MIN: Record<"width" | "minWidth" | "maxWidth", number> = {
  width: 1,
  minWidth: 0,
  maxWidth: 1
};

function validateStackSlot(stack: unknown, where: string, ctx: Ctx): void {
  if (stack === undefined) {
    return;
  }

  if (!isRecord(stack)) {
    ctx.issues.push(createIssue(`${where}.stack`, "stack_invalid"));
    return;
  }

  for (const key of ["width", "minWidth", "maxWidth"] as const) {
    if (stack[key] !== undefined && !isCssLengthValue(stack[key], STACK_LENGTH_MIN[key])) {
      ctx.issues.push(createIssue(`${where}.stack.${key}`, "stack_invalid"));
    }
  }

  if (stack.align !== undefined && stack.align !== "start" && stack.align !== "center" && stack.align !== "end") {
    ctx.issues.push(createIssue(`${where}.stack.align`, "stack_invalid"));
  }
}

/**
 * A block's fixed column width (used when the block is a column of a table
 * subform). When present it must be a positive, finite number of pixels; the
 * editor's write path floors it to an integer ≥ 1. Honored only under a table
 * subform parent; a stray value elsewhere is inert.
 */
function validateColumnWidth(columnWidth: unknown, where: string, ctx: Ctx): void {
  if (columnWidth === undefined) {
    return;
  }

  if (typeof columnWidth !== "number" || !Number.isFinite(columnWidth) || columnWidth <= 0) {
    ctx.issues.push(createIssue(`${where}.columnWidth`, "column_width_invalid"));
  }
}
