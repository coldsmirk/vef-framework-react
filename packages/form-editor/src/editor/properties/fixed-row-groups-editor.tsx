import type { ChangeEvent, ReactElement } from "react";

import type {
  CodeSetDescriptor,
  DataSourceApi,
  FieldOptionSource,
  FixedRowGroup,
  FormDataSource
} from "../../types";

import { css } from "@emotion/react";
import { Button, globalCssVars, Input } from "@vef-framework-react/components";
import { DragDropProvider, RestrictToVerticalAxis, useSortable } from "@vef-framework-react/core";
import { useState } from "react";

import { assertNever } from "../../engine/assert-never";
import { findDataSourceApi } from "../../engine/data-source-apis";
import { EditorIcon } from "../../icons";
import { findCodeSetName, useCodeSetCatalog } from "../code-set-catalog";
import { useDataSourceApis } from "../data-source-apis";
import {
  dataListMetaDotCss,
  dataListNameCss,
  dataListPrimaryLineCss,
  dataListSecondaryLineCss,
  dataListSummaryCss,
  dataListUnnamedCss,
  dataListWarningIconCss
} from "./data-list";
import { OptionSourceEditor } from "./entries/options-source";
import { draggingRowCss, DragHandle, useSortableRows } from "./sortable-rows";

const containerCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 8,
  minWidth: 0
});

const sectionTitleCss = css({
  fontSize: globalCssVars.fontSize,
  fontWeight: 500,
  color: globalCssVars.colorTextSecondary
});

const listCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 8,
  minWidth: 0
});

const cardCss = css({
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadius,
  background: globalCssVars.colorBgContainer
});

const headerCss = css({
  display: "flex",
  alignItems: "center",
  gap: 4,
  minWidth: 0,
  padding: "5px 6px 5px 8px",
  background: globalCssVars.colorFillQuaternary,
  borderRadius: globalCssVars.borderRadius
});

const headerExpandedCss = css({
  borderBottomLeftRadius: 0,
  borderBottomRightRadius: 0,
  borderBottom: `1px solid ${globalCssVars.colorBorderSecondary}`
});

const toggleCss = css({
  display: "flex",
  alignItems: "center",
  gap: 6,
  flex: 1,
  minWidth: 0,
  overflow: "hidden",
  padding: "2px 4px",
  border: "none",
  borderRadius: globalCssVars.borderRadiusSm,
  background: "transparent",
  font: "inherit",
  color: globalCssVars.colorText,
  textAlign: "left",
  cursor: "pointer",

  "&:hover": {
    background: globalCssVars.colorFillTertiary
  },

  "&:focus-visible": {
    outline: "none",
    boxShadow: `0 0 0 2px ${globalCssVars.colorPrimaryBorder}`
  },

  "& > svg": {
    width: 14,
    height: 14,
    flexShrink: 0,
    color: globalCssVars.colorTextTertiary
  }
});

// Two-line compact header reusing `data-list` typography: line 1 holds the
// group name alone so code and source never squeeze it; line 2 carries muted
// code · source, both truncating inside the button before reaching siblings.
const toggleContentCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 2,
  flex: 1,
  minWidth: 0,
  overflow: "hidden"
});

const codeSummaryCss = css({
  fontFamily: globalCssVars.fontFamilyCode
});

const removeButtonCss = css({
  flexShrink: 0
});

const bodyCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 12,
  padding: 10
});

const fieldCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 4
});

const fieldLabelCss = css({
  fontSize: globalCssVars.fontSizeSm,
  fontWeight: 500,
  color: globalCssVars.colorTextSecondary
});

const warningCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorWarningText,
  lineHeight: 1.4
});

function summarizeSource(
  source: FieldOptionSource,
  dataSources: readonly FormDataSource[],
  codeSetCatalog: readonly CodeSetDescriptor[],
  apis: readonly DataSourceApi[]
): string {
  switch (source.kind) {
    case "static": {
      return `静态 ${source.options.length} 项`;
    }

    case "ref": {
      const name = dataSources.find(entry => entry.id === source.dataSourceId)?.name.trim();

      return name !== undefined && name.length > 0 ? `数据源 · ${name}` : "数据源";
    }

    case "codeSet": {
      const key = source.codeSet.trim();

      if (key.length === 0) {
        return "字典";
      }

      return `字典 · ${findCodeSetName(codeSetCatalog, key) ?? key}`;
    }

    case "remote": {
      const label = findDataSourceApi(apis, source.request)?.label.trim();

      return label !== undefined && label.length > 0 ? `远程 · ${label}` : "远程";
    }

    default: {
      return assertNever(source);
    }
  }
}

function nextUniqueGroupSeed(groups: readonly FixedRowGroup[]): { value: string; label: string } {
  const used = new Set(groups.map(group => group.value.trim()));
  let index = groups.length + 1;

  while (used.has(`group${index}`)) {
    index += 1;
  }

  return {
    value: `group${index}`,
    label: `分组 ${index}`
  };
}

interface SortableGroupCardProps {
  id: string;
  index: number;
  group: FixedRowGroup;
  dataSources: FormDataSource[];
  sourceSummary: string;
  expanded: boolean;
  canReorder: boolean;
  canRemove: boolean;
  isDuplicateValue: (trimmedValue: string) => boolean;
  onToggle: () => void;
  onChange: (next: FixedRowGroup, coalesceKey?: string) => void;
  onRemove: () => void;
}

function SortableGroupCard({
  canRemove,
  canReorder,
  dataSources,
  expanded,
  group,
  id,
  index,
  isDuplicateValue,
  onChange,
  onRemove,
  onToggle,
  sourceSummary
}: SortableGroupCardProps): ReactElement {
  const {
    handleRef,
    isDragging,
    ref
  } = useSortable({ id, index });
  const [codeDraft, setCodeDraft] = useState<string | null>(null);

  const trimmedLabel = group.label.trim();
  const labelEmpty = trimmedLabel.length === 0;
  const displayTitle = labelEmpty ? "未命名分组" : trimmedLabel;
  const trimmedCode = group.value.trim();

  const trimmedCandidate = (codeDraft ?? group.value).trim();
  const codeEmpty = trimmedCandidate.length === 0;
  const codeDuplicate = trimmedCandidate.length > 0 && isDuplicateValue(trimmedCandidate);

  const commitCode = (): void => {
    if (codeDraft === null) {
      return;
    }

    const trimmed = codeDraft.trim();

    setCodeDraft(null);

    if (trimmed.length === 0 || isDuplicateValue(trimmed)) {
      return;
    }

    if (trimmed !== group.value) {
      onChange({ ...group, value: trimmed });
    }
  };

  return (
    <div ref={ref} css={[cardCss, isDragging && draggingRowCss]}>
      <div css={[headerCss, expanded && headerExpandedCss]}>
        {canReorder ? <DragHandle handleRef={handleRef} label="拖动分组排序" /> : null}

        <button
          aria-expanded={expanded}
          css={toggleCss}
          type="button"
          onClick={onToggle}
        >
          <EditorIcon name={expanded ? "chevron-down" : "chevron-right"} />

          <span css={toggleContentCss}>
            <span css={dataListPrimaryLineCss} data-group-primary="">
              {labelEmpty
                ? (
                    <span aria-hidden css={dataListWarningIconCss}>
                      <EditorIcon name="triangle-alert" />
                    </span>
                  )
                : null}

              <span
                css={[dataListNameCss, labelEmpty && dataListUnnamedCss]}
                data-unnamed={labelEmpty ? "true" : undefined}
              >
                {displayTitle}
              </span>
            </span>

            <span css={dataListSecondaryLineCss} data-group-meta="">
              {trimmedCode.length > 0
                ? (
                    <>
                      <span css={[dataListSummaryCss, codeSummaryCss]}>{trimmedCode}</span>
                      <span aria-hidden css={dataListMetaDotCss}>·</span>
                    </>
                  )
                : null}

              <span css={dataListSummaryCss}>{sourceSummary}</span>
            </span>
          </span>
        </button>

        <Button
          aria-label="删除分组"
          css={removeButtonCss}
          disabled={!canRemove}
          icon={<EditorIcon name="trash-2" />}
          size="small"
          type="text"
          onClick={onRemove}
        />
      </div>

      {expanded
        ? (
            <div css={bodyCss}>
              <div css={fieldCss}>
                <span css={fieldLabelCss}>分组名称</span>

                <Input
                  aria-invalid={labelEmpty || undefined}
                  aria-label="分组名称"
                  placeholder={`分组 ${index + 1}`}
                  status={labelEmpty ? "warning" : undefined}
                  value={group.label}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => onChange({ ...group, label: event.target.value }, `group:${id}:label`)}
                />

                {labelEmpty ? <span css={warningCss}>分组名称不能为空</span> : null}
              </div>

              <div css={fieldCss}>
                <span css={fieldLabelCss}>分组编码</span>

                <Input
                  aria-invalid={codeEmpty || codeDuplicate || undefined}
                  aria-label="分组编码"
                  placeholder={`group${index + 1}`}
                  status={codeEmpty || codeDuplicate ? "warning" : undefined}
                  value={codeDraft ?? group.value}
                  onBlur={commitCode}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => setCodeDraft(event.target.value)}
                  onFocus={() => setCodeDraft(group.value)}
                  onPressEnter={commitCode}
                />

                {codeEmpty ? <span css={warningCss}>分组编码不能为空</span> : null}
                {codeDuplicate ? <span css={warningCss}>分组编码不能重复</span> : null}
              </div>

              <OptionSourceEditor
                allowBulkPaste
                confirmTitle="切换该分组的数据源将丢弃当前配置"
                dataSources={dataSources}
                label="本组行项目来源"
                source={group.dataSource}
                onChange={dataSource => onChange({ ...group, dataSource })}
              />
            </div>
          )
        : null}
    </div>
  );
}

export interface FixedRowGroupsEditorProps {
  groups: FixedRowGroup[];
  dataSources: FormDataSource[];
  onChange: (next: FixedRowGroup[], coalesceKey?: string) => void;
}

/**
 * Ordered list editor for the groups of a grouped fixed-row subform. Each
 * group owns a label, a unique trimmed code (draft-buffered so an edit in
 * progress never writes blank or colliding codes), and its own
 * {@link OptionSourceEditor}. Reordering uses the shared `useSortableRows` /
 * `DragHandle` contract so focus and expand state stay attached to the moved
 * group.
 */
export function FixedRowGroupsEditor({
  dataSources,
  groups,
  onChange
}: FixedRowGroupsEditorProps): ReactElement {
  const codeSetCatalog = useCodeSetCatalog();
  const apis = useDataSourceApis();
  const rows = useSortableRows(groups, next => onChange(next));
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set(rows.ids.slice(0, 1)));

  const toggleGroup = (id: string): void => {
    setExpandedIds(prev => {
      const next = new Set(prev);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  };

  const handleAdd = (): void => {
    const seed = nextUniqueGroupSeed(groups);
    const addedIds = rows.append([
      {
        value: seed.value,
        label: seed.label,
        dataSource: { kind: "static", options: [] }
      }
    ]);

    const addedId = addedIds[0];

    if (addedId !== undefined) {
      setExpandedIds(prev => new Set([...prev, addedId]));
    }
  };

  const handleRemove = (index: number, id: string): void => {
    setExpandedIds(prev => {
      if (!prev.has(id)) {
        return prev;
      }

      const next = new Set(prev);

      next.delete(id);

      return next;
    });
    rows.remove(index);
  };

  return (
    <div css={containerCss}>
      <span css={sectionTitleCss}>分组列表</span>

      <DragDropProvider modifiers={[RestrictToVerticalAxis]} onDragEnd={rows.handleDragEnd}>
        <div css={listCss}>
          {groups.map((group, index) => {
            const id = rows.ids[index];

            return id === undefined
              ? null
              : (
                  <SortableGroupCard
                    key={id}
                    canRemove={groups.length > 1}
                    canReorder={groups.length > 1}
                    dataSources={dataSources}
                    expanded={expandedIds.has(id)}
                    group={group}
                    id={id}
                    index={index}
                    isDuplicateValue={trimmed => groups.some((other, otherIndex) => otherIndex !== index && other.value.trim() === trimmed)}
                    sourceSummary={summarizeSource(group.dataSource, dataSources, codeSetCatalog, apis)}
                    onChange={(next, coalesceKey) => onChange(groups.with(index, next), coalesceKey)}
                    onRemove={() => handleRemove(index, id)}
                    onToggle={() => toggleGroup(id)}
                  />
                );
          })}
        </div>
      </DragDropProvider>

      <Button block icon={<EditorIcon name="plus" />} type="dashed" onClick={handleAdd}>
        新增分组
      </Button>
    </div>
  );
}
