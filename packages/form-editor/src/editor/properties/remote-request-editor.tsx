import type { SelectProps } from "@vef-framework-react/components";
import type { ChangeEvent, ReactElement, ReactNode } from "react";

import type {
  DataSourceApi,
  DataSourceApiParam,
  DataSourceApiParamLocation,
  DynamicValue,
  RemoteDataSourceRequest
} from "../../types";

import { css } from "@emotion/react";
import { Button, globalCssVars, Input, Select } from "@vef-framework-react/components";
import { omit } from "@vef-framework-react/shared";
import { useMemo, useState } from "react";

import { endpointKey, findDataSourceApi } from "../../engine/data-source-apis";
import { paramChannelOf } from "../../engine/request-channels";
import { EditorIcon } from "../../icons";
import { useDataSourceApis } from "../data-source-apis";
import { DynamicValueEditor } from "./dynamic-value-editor";

export const requestGridCss = css({
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 8,

  "@container (min-width: 500px)": {
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))"
  }
});

/**
 * The vertical rhythm of a whole request editor: its groups sit further apart
 * than the controls inside a group. Declares an inline-size container so the
 * field-mapping grid and parameter value rows widen into single-line layouts
 * inside the data-source modal while staying compact inside the 400px
 * properties panel.
 */
export const requestEditorCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 14,
  containerType: "inline-size"
});

// resource / action share the row; the version is a short token beside them.
// The row wraps instead of shrinking: in a narrow panel the version drops to a
// line of its own rather than squeezing an action name like `find_options`
// into a clipped box.
const endpointRowCss = css({
  display: "flex",
  flexWrap: "wrap",
  gap: 8,

  "& > *": {
    flex: "1 1 120px"
  },

  "& > :last-child": {
    flex: "0 0 84px"
  }
});

const sectionCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 8
});

const sectionHeaderCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 2
});

const sectionTitleCss = css({
  fontSize: globalCssVars.fontSizeSm,
  fontWeight: 500,
  color: globalCssVars.colorTextSecondary
});

const sectionHintCss = css({
  fontSize: globalCssVars.fontSizeSm,
  lineHeight: 1.5,
  color: globalCssVars.colorTextTertiary
});

const labeledControlCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 4,
  minWidth: 0
});

const controlLabelCss = css({
  fontSize: globalCssVars.fontSizeSm,
  lineHeight: 1.4,
  color: globalCssVars.colorTextTertiary
});

const warningCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorWarningText,
  lineHeight: 1.5
});

const rowCss = css({
  display: "flex",
  alignItems: "flex-start",
  gap: 8
});

const nameCellCss = css({
  width: 120,
  flexShrink: 0
});

const nameColumnCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 2
});

const declaredNameCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 2,
  paddingTop: 5,
  minWidth: 0,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorText,
  wordBreak: "break-all"
});

const requiredMarkCss = css({
  marginLeft: 2,
  color: globalCssVars.colorError
});

const paramNameCss = css({
  fontFamily: globalCssVars.fontFamilyCode,
  color: globalCssVars.colorTextTertiary
});

const valueCellCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 4,
  flex: 1,
  minWidth: 0
});

const hintCss = css({
  fontSize: globalCssVars.fontSizeSm,
  lineHeight: 1.5,
  color: globalCssVars.colorTextTertiary
});

const CUSTOM_API = "custom";

const selectFullWidth = { width: "100%" } as const;

const apiOptionCss = css({
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  lineHeight: 1.4
});

const apiEndpointCss = css({
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap"
});

const apiOptionHintCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

const apiSummaryCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 2,
  fontSize: globalCssVars.fontSizeSm,
  lineHeight: 1.5,
  color: globalCssVars.colorTextTertiary
});

const EMPTY_LITERAL: DynamicValue = { kind: "literal", value: "" };

const NO_DECLARED_PARAMS: readonly DataSourceApiParam[] = [];

type RequestParams = RemoteDataSourceRequest["params"];

type ParamEntry = [name: string, value: DynamicValue];

/**
 * A row added with "新增参数" that has no name yet. A param cannot be stored
 * without a name, so it waits here — UI-only, keyed by `id` — until it gets
 * one that no other parameter holds.
 */
interface PendingParamRow {
  id: string;
  value: DynamicValue;
}

let pendingParamRowCounter = 0;

function nextPendingParamRowId(): string {
  pendingParamRowCounter += 1;

  return `param-row-${pendingParamRowCounter}`;
}

function isUnbound(value: DynamicValue): boolean {
  return value.kind === "literal" && (value.value === undefined || value.value === "");
}

function paramsFrom(entries: readonly ParamEntry[]): RequestParams {
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/**
 * A request with one parameter channel (`params` or `meta`) replaced, omitting
 * the key when there are none.
 */
export function withRequestChannel(
  request: RemoteDataSourceRequest,
  channel: DataSourceApiParamLocation,
  values: RequestParams
): RemoteDataSourceRequest {
  return values === undefined ? omit(request, [channel]) : { ...request, [channel]: values };
}

/**
 * A request with its params replaced, omitting the key when there are none.
 */
export function withRequestParams(request: RemoteDataSourceRequest, params: RequestParams): RemoteDataSourceRequest {
  return withRequestChannel(request, "params", params);
}

/**
 * A request with its meta channel replaced, omitting the key when there are none.
 */
export function withRequestMeta(request: RemoteDataSourceRequest, meta: RequestParams): RemoteDataSourceRequest {
  return withRequestChannel(request, "meta", meta);
}

function setRequestChannelValue(
  request: RemoteDataSourceRequest,
  channel: DataSourceApiParamLocation,
  name: string,
  value: DynamicValue
): RemoteDataSourceRequest {
  const entries: ParamEntry[] = Object.entries(request[channel] ?? {});

  if (isUnbound(value)) {
    return withRequestChannel(request, channel, paramsFrom(entries.filter(([existing]) => existing !== name)));
  }

  const exists = entries.some(([existing]) => existing === name);
  const next: ParamEntry[] = exists
    ? entries.map(([existing, current]) => [existing, existing === name ? value : current])
    : [...entries, [name, value]];

  return withRequestChannel(request, channel, paramsFrom(next));
}

export interface RequestSectionProps {
  title: string;
  hint?: ReactNode;
  children: ReactNode;
}

/**
 * One part of a request — its field mapping, its parameters — under a quiet
 * caption, so the editor reads as a few named groups rather than one run of
 * inputs.
 */
export function RequestSection({
  children,
  hint,
  title
}: RequestSectionProps): ReactElement {
  return (
    <div css={sectionCss}>
      <div css={sectionHeaderCss}>
        <span css={sectionTitleCss}>{title}</span>
        {hint === undefined ? null : <span css={sectionHintCss}>{hint}</span>}
      </div>

      {children}
    </div>
  );
}

/**
 * A control under a small caption. A placeholder is no label: it vanishes the
 * moment the field holds a value, and `md/staff` beside `find_options` no
 * longer says which box is the resource.
 */
export function LabeledControl({ children, label }: { label: string; children: ReactNode }): ReactElement {
  return (
    <label css={labeledControlCss}>
      <span css={controlLabelCss}>{label}</span>
      {children}
    </label>
  );
}

export interface RequestParamsEditorProps {
  params: RequestParams;
  /**
   * The parameters an API declares: listed first, under their names and
   * labels, with only the value to bind. Free rows follow either way.
   */
  declared?: readonly DataSourceApiParam[];
  title?: string;
  hint?: ReactNode;
  addLabel?: string;
  namePlaceholder?: string;
  removeLabel?: string;
  onChange: (params: RequestParams) => void;
}

interface ChannelFreeParamsProps {
  entries: readonly ParamEntry[];
  excludedNames: ReadonlySet<string>;
  addLabel?: string;
  namePlaceholder?: string;
  removeLabel?: string;
  showAddButton?: boolean;
  onCommit: (next: ParamEntry[]) => void;
}

/**
 * Editable undeclared rows (plus optional "新增…" pending-row buffer) for a
 * single request channel (`params` or `meta`). Shared between custom-mode
 * channel editors and catalog-mode overflow rows so rename collision checks
 * and pending-row lifecycles live in one place.
 */
function ChannelFreeParams({
  addLabel = "新增参数",
  entries,
  excludedNames,
  namePlaceholder = "参数名",
  onCommit,
  removeLabel = "删除参数",
  showAddButton = true
}: ChannelFreeParamsProps): ReactElement {
  const [pending, setPending] = useState<PendingParamRow[]>([]);
  const freeEntries = entries.filter(([name]) => !excludedNames.has(name));
  const isTaken = (name: string): boolean => excludedNames.has(name) || entries.some(([existing]) => existing === name);

  const nameRow = (row: PendingParamRow, name: string): void => {
    setPending(rows => rows.filter(candidate => candidate.id !== row.id));
    onCommit([...entries, [name, row.value]]);
  };

  return (
    <>
      {freeEntries.map(([name, value]) => (
        <FreeParamRow
          key={name}
          isTaken={isTaken}
          name={name}
          namePlaceholder={namePlaceholder}
          removeLabel={removeLabel}
          value={value}
          onNameCommit={next => onCommit(entries.map(([existing, current]) => [existing === name ? next : existing, current]))}
          onRemove={() => onCommit(entries.filter(([existing]) => existing !== name))}
          onValueChange={next => onCommit(entries.map(([existing, current]) => [existing, existing === name ? next : current]))}
        />
      ))}

      {pending.map(row => (
        <FreeParamRow
          key={row.id}
          isTaken={isTaken}
          name=""
          namePlaceholder={namePlaceholder}
          removeLabel={removeLabel}
          value={row.value}
          onNameCommit={next => nameRow(row, next)}
          onRemove={() => setPending(rows => rows.filter(candidate => candidate.id !== row.id))}
          onValueChange={next => setPending(rows => rows.map(candidate => candidate.id === row.id ? { ...candidate, value: next } : candidate))}
        />
      ))}

      {showAddButton
        ? (
            <Button
              block
              icon={<EditorIcon name="plus" />}
              type="dashed"
              onClick={() => setPending(rows => [...rows, { id: nextPendingParamRowId(), value: EMPTY_LITERAL }])}
            >
              {addLabel}
            </Button>
          )
        : null}
    </>
  );
}

/**
 * Editor for one request parameter channel (`params` or `meta`). Each value is
 * a fixed literal, scope-path reference, or expression evaluated against the
 * live form, which is what makes a cascading select work.
 *
 * The channel record is the only source of truth for a named parameter. A
 * name is draft-buffered and committed on blur / Enter, and only once it is
 * non-blank and held by no other parameter — so a rename in progress can never
 * collapse two rows into one record key (and lose a value) or store a param
 * named `""`. An unbound declared parameter is omitted rather than sent empty:
 * an empty filter is not "no filter".
 */
export function RequestParamsEditor({
  addLabel = "新增参数",
  declared = NO_DECLARED_PARAMS,
  hint = "支持固定值、引用字段 / 变量或表达式",
  namePlaceholder = "参数名",
  onChange,
  params,
  removeLabel = "删除参数",
  title = "请求参数"
}: RequestParamsEditorProps): ReactElement {
  const declaredNames = useMemo(() => new Set(declared.map(param => param.name)), [declared]);
  const entries: ParamEntry[] = Object.entries(params ?? {});

  const commit = (next: ParamEntry[]): void => {
    onChange(paramsFrom(next));
  };

  const setDeclaredValue = (name: string, value: DynamicValue): void => {
    if (isUnbound(value)) {
      commit(entries.filter(([existing]) => existing !== name));
      return;
    }

    const exists = entries.some(([existing]) => existing === name);
    commit(exists ? entries.map(([existing, current]) => [existing, existing === name ? value : current]) : [...entries, [name, value]]);
  };

  return (
    <RequestSection hint={hint} title={title}>
      {declared.map(param => (
        <DeclaredParamRow
          key={param.name}
          param={param}
          value={params?.[param.name]}
          onChange={value => setDeclaredValue(param.name, value)}
        />
      ))}

      <ChannelFreeParams
        addLabel={addLabel}
        entries={entries}
        excludedNames={declaredNames}
        namePlaceholder={namePlaceholder}
        removeLabel={removeLabel}
        onCommit={commit}
      />
    </RequestSection>
  );
}

interface CatalogDeclaredParamsEditorProps {
  declared: readonly DataSourceApiParam[];
  request: RemoteDataSourceRequest;
  onChange: (request: RemoteDataSourceRequest) => void;
}

/**
 * Channel-aware parameter editor for a picked catalog API. Renders every
 * declared parameter in catalog display order while reading and writing its
 * declared channel (`params` or `meta`), and preserves any extra undeclared
 * entries already present on either channel.
 */
function CatalogDeclaredParamsEditor({
  declared,
  onChange,
  request
}: CatalogDeclaredParamsEditorProps): ReactElement {
  const { declaredMetaNames, declaredParamNames } = useMemo(() => {
    const paramNames = new Set<string>();
    const metaNames = new Set<string>();

    for (const param of declared) {
      if (paramChannelOf(param) === "meta") {
        metaNames.add(param.name);
      } else {
        paramNames.add(param.name);
      }
    }

    return {
      declaredParamNames: paramNames,
      declaredMetaNames: metaNames
    };
  }, [declared]);

  const paramEntries: ParamEntry[] = Object.entries(request.params ?? {});
  const metaEntries: ParamEntry[] = Object.entries(request.meta ?? {});
  const hasFreeMetaEntries = metaEntries.some(([name]) => !declaredMetaNames.has(name));

  return (
    <>
      <RequestSection hint="支持固定值、引用字段 / 变量或表达式" title="请求参数">
        {declared.map(param => {
          const channel = paramChannelOf(param);

          return (
            <DeclaredParamRow
              key={`${channel}:${param.name}`}
              param={param}
              value={request[channel]?.[param.name]}
              onChange={value => onChange(setRequestChannelValue(request, channel, param.name, value))}
            />
          );
        })}

        <ChannelFreeParams
          entries={paramEntries}
          excludedNames={declaredParamNames}
          onCommit={next => onChange(withRequestParams(request, paramsFrom(next)))}
        />
      </RequestSection>

      {hasFreeMetaEntries
        ? (
            <RequestSection hint="未在目录中声明的额外元数据参数" title="额外请求元数据（meta）">
              <ChannelFreeParams
                entries={metaEntries}
                excludedNames={declaredMetaNames}
                namePlaceholder="元数据名"
                removeLabel="删除元数据"
                showAddButton={false}
                onCommit={next => onChange(withRequestMeta(request, paramsFrom(next)))}
              />
            </RequestSection>
          )
        : null}
    </>
  );
}

interface FreeParamRowProps {
  name: string;
  value: DynamicValue;
  namePlaceholder?: string;
  removeLabel?: string;
  isTaken: (name: string) => boolean;
  onNameCommit: (name: string) => void;
  onValueChange: (value: DynamicValue) => void;
  onRemove: () => void;
}

/**
 * A parameter the designer names. The name is a draft while it is edited (see
 * {@link RequestParamsEditor}); a blank or taken name is flagged and, on
 * commit, discarded in favour of the name the row already had.
 */
function FreeParamRow({
  isTaken,
  name,
  namePlaceholder = "参数名",
  onNameCommit,
  onRemove,
  onValueChange,
  removeLabel = "删除参数",
  value
}: FreeParamRowProps): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const candidate = (draft ?? name).trim();
  const collides = candidate.length > 0 && candidate !== name && isTaken(candidate);

  const commit = (): void => {
    if (draft === null) {
      return;
    }

    setDraft(null);

    if (candidate.length > 0 && candidate !== name && !collides) {
      onNameCommit(candidate);
    }
  };

  return (
    <div css={rowCss}>
      <div css={[nameCellCss, nameColumnCss]}>
        <Input
          aria-label={namePlaceholder}
          placeholder={namePlaceholder}
          status={collides ? "warning" : undefined}
          value={draft ?? name}
          onBlur={commit}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setDraft(event.target.value)}
          onFocus={() => setDraft(name)}
          onPressEnter={commit}
        />

        {collides ? <span css={warningCss}>参数名已存在</span> : null}
      </div>

      <div css={valueCellCss}>
        <DynamicValueEditor
          expressionPlaceholder="$form.departmentId"
          literalPlaceholder="固定值"
          value={value}
          onChange={onValueChange}
        />
      </div>

      <Button aria-label={removeLabel} icon={<EditorIcon name="trash-2" />} type="text" onClick={onRemove} />
    </div>
  );
}

interface DeclaredParamRowProps {
  param: DataSourceApiParam;
  value: DynamicValue | undefined;
  onChange: (value: DynamicValue) => void;
}

function DeclaredParamRow({
  onChange,
  param,
  value
}: DeclaredParamRowProps): ReactElement {
  const label = param.label ?? param.name;
  const unbound = value === undefined || isUnbound(value);

  return (
    <div css={rowCss}>
      <div css={[nameCellCss, declaredNameCss]}>
        <span>
          {label}
          {param.required ? <span aria-hidden css={requiredMarkCss}>*</span> : null}
        </span>

        {label === param.name ? null : <span css={paramNameCss}>{param.name}</span>}
      </div>

      <div css={valueCellCss}>
        <DynamicValueEditor
          expressionPlaceholder="$applicant.departmentId"
          literalPlaceholder={param.required ? "必填" : "可选，留空则不传"}
          value={value ?? EMPTY_LITERAL}
          onChange={onChange}
        />

        {param.required && unbound ? <span css={warningCss}>必填参数尚未绑定</span> : null}
        {param.description ? <span css={hintCss}>{param.description}</span> : null}
      </div>
    </div>
  );
}

interface RequestEndpointFieldsProps {
  request: RemoteDataSourceRequest;
  onChange: (request: RemoteDataSourceRequest) => void;
}

/**
 * The hand-entered endpoint: resource / action / version.
 */
function RequestEndpointFields({ onChange, request }: RequestEndpointFieldsProps): ReactElement {
  const setVersion = (version: string): void => {
    // A cleared version is "the default", not an empty version to send.
    onChange(version.trim().length > 0 ? { ...request, version } : omit(request, ["version"]));
  };

  return (
    <div css={endpointRowCss}>
      <LabeledControl label="资源">
        <Input placeholder="如 sys/user" value={request.resource} onChange={event => onChange({ ...request, resource: event.target.value })} />
      </LabeledControl>

      <LabeledControl label="动作">
        <Input placeholder="如 find_options" value={request.action} onChange={event => onChange({ ...request, action: event.target.value })} />
      </LabeledControl>

      <LabeledControl label="版本">
        <Input placeholder="v1" value={request.version ?? ""} onChange={event => setVersion(event.target.value)} />
      </LabeledControl>
    </div>
  );
}

export function describeEndpoint(endpoint: Pick<RemoteDataSourceRequest, "action" | "resource" | "version">): string {
  return [endpoint.resource, endpoint.action, endpoint.version].filter(Boolean).join(" · ");
}

interface CatalogApiOption {
  value: string;
  label: string;
  title: string;
}

/**
 * Picker options grouped by catalog `group` headings (ungrouped APIs first),
 * followed by the hand-typed escape hatch. Shared by remote option sources and
 * `api_call` actions so both surfaces present the exact same API catalog.
 */
function buildCatalogApiOptions(apis: readonly DataSourceApi[]): NonNullable<SelectProps["options"]> {
  const ungrouped: CatalogApiOption[] = [];
  const groups = new Map<string, CatalogApiOption[]>();

  for (const api of apis) {
    const option: CatalogApiOption = {
      value: endpointKey(api),
      label: api.label,
      title: describeEndpoint(api)
    };

    if (api.group === undefined) {
      ungrouped.push(option);
    } else {
      groups.set(api.group, [...groups.get(api.group) ?? [], option]);
    }
  }

  return [
    ...ungrouped,
    ...[...groups].map(([group, options]) => {
      return {
        label: group,
        title: group,
        options
      };
    }),
    {
      value: CUSTOM_API,
      label: "自定义接口",
      title: "手动填写接口资源与动作"
    }
  ];
}

/**
 * Build the request an API pick produces: copies the API's endpoint and keeps
 * each declared parameter's existing bound value in its declared channel
 * (`params` or `meta`, falling back to its declared default), dropping
 * parameters that belonged to the previous endpoint.
 */
export function buildRequestForApi(
  api: DataSourceApi,
  current: RemoteDataSourceRequest
): RemoteDataSourceRequest {
  const declaredParams = api.params ?? [];
  const paramEntries: ParamEntry[] = [];
  const metaEntries: ParamEntry[] = [];

  for (const param of declaredParams) {
    const channel = paramChannelOf(param);
    const value = current[channel]?.[param.name] ?? param.defaultValue;

    if (value === undefined) {
      continue;
    }

    if (channel === "meta") {
      metaEntries.push([param.name, value]);
    } else {
      paramEntries.push([param.name, value]);
    }
  }

  let next: RemoteDataSourceRequest = {
    resource: api.resource,
    action: api.action,
    ...api.version !== undefined && { version: api.version }
  };

  next = withRequestParams(next, paramsFrom(paramEntries));
  next = withRequestMeta(next, paramsFrom(metaEntries));

  return next;
}

export interface CatalogRemoteRequestEditorProps {
  request: RemoteDataSourceRequest;
  /**
   * Called when the designer selects a catalog entry. Defaults to committing
   * `buildRequestForApi(api, request)` through `onChange`. Option-source
   * editors override this so they commit the API's `mapping` atomically with
   * the request.
   */
  onPickApi?: (api: DataSourceApi, nextRequest: RemoteDataSourceRequest) => void;
  onChange: (request: RemoteDataSourceRequest) => void;
  /**
   * Extra summary lines rendered beneath the picked catalog API's endpoint
   * (e.g. option mapping summary or declared return fields).
   */
  pickedSummaryExtra?: (api: DataSourceApi) => ReactNode;
  /**
   * Extra section rendered between endpoint fields and params in custom mode
   * (e.g. option field mapping for remote option sources).
   */
  customExtra?: ReactNode;
  /**
   * Show declared return fields (`api.fields`) in the picked API summary.
   */
  showDeclaredFields?: boolean;
}

/**
 * Shared catalog-backed remote request editor used by both remote option
 * sources and `api_call` actions. Leads with a grouped searchable API picker
 * when the host supplies `dataSourceApis`, keeping "自定义接口" (and hand-typed
 * fallback when no catalog exists) for endpoints outside the catalog.
 */
export function CatalogRemoteRequestEditor({
  customExtra,
  onChange,
  onPickApi,
  pickedSummaryExtra,
  request,
  showDeclaredFields = false
}: CatalogRemoteRequestEditorProps): ReactElement {
  const apis = useDataSourceApis();
  const picked = findDataSourceApi(apis, request);
  // Set when the designer explicitly chooses to type a request by hand: a blank
  // request or one still matching a catalog entry would otherwise read as
  // catalog-picked.
  const [customChosen, setCustomChosen] = useState(false);
  const blank = request.resource.length === 0 && request.action.length === 0;
  const custom = apis.length === 0 || customChosen || (picked === undefined && !blank);

  const handlePick = (value: unknown): void => {
    if (value === CUSTOM_API) {
      setCustomChosen(true);
      return;
    }

    const api = apis.find(candidate => endpointKey(candidate) === value);

    if (api !== undefined) {
      setCustomChosen(false);
      const nextRequest = buildRequestForApi(api, request);

      if (onPickApi === undefined) {
        onChange(nextRequest);
      } else {
        onPickApi(api, nextRequest);
      }
    }
  };

  return (
    <div css={requestEditorCss}>
      {apis.length > 0
        ? (
            <Select
              aria-label="接口"
              options={buildCatalogApiOptions(apis)}
              placeholder="选择接口"
              showSearch={{ optionFilterProp: ["label", "title"] }}
              style={selectFullWidth}
              value={custom ? CUSTOM_API : picked === undefined ? undefined : endpointKey(picked)}
              optionRender={option => (
                <span css={apiOptionCss}>
                  <span>{option.label}</span>
                  <span css={option.value === CUSTOM_API ? apiOptionHintCss : apiEndpointCss}>{option.data.title}</span>
                </span>
              )}
              onChange={handlePick}
            />
          )
        : null}

      {custom
        ? (
            <>
              <RequestEndpointFields request={request} onChange={onChange} />
              {customExtra}
              <RequestParamsEditor params={request.params} onChange={params => onChange(withRequestParams(request, params))} />

              <RequestParamsEditor
                addLabel="新增元数据"
                hint="查询条件、分页、选项列配置等（CRUD 读接口从此通道读取）"
                namePlaceholder="元数据名"
                params={request.meta}
                removeLabel="删除元数据"
                title="请求元数据（meta）"
                onChange={meta => onChange(withRequestMeta(request, meta))}
              />
            </>
          )
        : null}

      {!custom && picked !== undefined
        ? (
            <>
              <span css={apiSummaryCss}>
                {picked.description === undefined ? null : <span>{picked.description}</span>}
                <span css={apiEndpointCss}>{describeEndpoint(picked)}</span>
                {pickedSummaryExtra?.(picked)}

                {showDeclaredFields && picked.fields !== undefined && picked.fields.length > 0
                  ? <span>{`返回字段：${picked.fields.map(field => field.label).join("、")}`}</span>
                  : null}
              </span>

              <CatalogDeclaredParamsEditor
                declared={picked.params ?? NO_DECLARED_PARAMS}
                request={request}
                onChange={onChange}
              />
            </>
          )
        : null}
    </div>
  );
}
