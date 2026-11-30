import type { CSSProperties, ReactElement, ReactNode } from "react";

import type { EditorViewMode } from "../../store/form-store";
import type {
  Block,
  ChromeTabItem,
  CodeSetQueryFn,
  FieldOptionSource,
  FlexNode,
  FormDataSource,
  FormField,
  FormSchema,
  GapScale,
  GridNode,
  KeyedFormField,
  PresentationDevice,
  PresentationLayer,
  SectionNode,
  SubformNode,
  TableSubform,
  TabsNode
} from "../../types";
import type { DropZoneData } from "../dnd";
import type { PreviewRuntime } from "../preview-runtime-context";
import type { DropZoneAccept, DropZoneDescriptor, ZoneOrientation } from "./drop-zones";

import { css } from "@emotion/react";
import { Flex, globalCssVars, Stack } from "@vef-framework-react/components";
import { CollisionPriority, useDroppable } from "@vef-framework-react/core";
import { isShallowEqual } from "@vef-framework-react/shared";
import { Activity, createContext, Fragment, lazy, memo, Suspense, use, useMemo, useRef, useState } from "react";

import { MobileScope } from "../../components/mobile/scope";
import { assertNever } from "../../engine/assert-never";
import { collectCodeSets } from "../../engine/code-sets";
import { isValidatableField } from "../../engine/keys";
import { resolvePresentation } from "../../engine/schema/presentation";
import {
  dynamicAddRowLabel,
  fixedRowGroupTitle,
  fixedRowItemTitle,
  getDynamicSubformRows,
  isFixedSubform,
  resolveStaticOptionSource
} from "../../engine/schema/subform";
import { isContainerNode } from "../../engine/schema/walk";
import { EditorIcon } from "../../icons";
import { CodeSetProvider, useCodeSetState } from "../../render/code-set-context";
import { DataSourceProvider } from "../../render/data-source-context";
import { FLEX_ALIGN_MAP, FLEX_JUSTIFY_MAP, flexSlotStyle } from "../../render/flex-style";
import { FormFieldRenderer } from "../../render/form-field";
import { FormRenderer } from "../../render/form-renderer";
import { gridCellStyle, gridColumnCount, gridContainerStyle } from "../../render/grid-style";
import { DEFAULT_STACK_GAP, resolveStackGap, stackSlotStyle } from "../../render/stack-style";
import { useContainerChrome, useFieldRegistry } from "../../store/engine-provider";
import { useFormEditorStore, useFormEditorStoreApi } from "../../store/form-store";
import { dropZoneId, fallbackDropZoneId, FIELD_DRAG_TYPE } from "../dnd";
import { usePreviewRuntime } from "../preview-runtime-context";
import { ACTION_BAR_RISE, CanvasField, STACK_GAP_VAR, SubtreeDraggingContext } from "./canvas-field";
import { DropIndicator } from "./drop-indicator";
import { composeAccept, inlineSlots, stackGapDescriptor } from "./drop-zones";
import { MobileActions } from "./mobile-actions";
import { MobileSeedState } from "./mobile-seed-state";
import { PhoneFrame, phoneViewportCss } from "./phone-frame";
import { isTableColumnField, makeColumnAccept } from "./subform-column-eligibility";
import { SampleCell } from "./subform-table-cell";
import { useScrollSelectionIntoView } from "./use-scroll-selection-into-view";

// The JSON workbench drags the whole CodeMirror stack (~1MB unminified) in
// with it; the split keeps that out of the editor's first paint — the chunk
// loads the first time the designer opens the JSON view.
const JsonSplitView = lazy(async () => {
  const module = await import("./json-split-view");

  return { default: module.JsonSplitView };
});

const surfaceLoadingCss = css({
  display: "flex",
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  minHeight: 160,
  color: globalCssVars.colorTextTertiary,
  fontSize: globalCssVars.fontSizeSm
});

function SurfaceLoading(): ReactElement {
  return <div css={surfaceLoadingCss}>正在加载编辑器…</div>;
}

/**
 * The active document's form-level stack gap in pixels, provided by
 * {@link EditDocument}. Container previews read it as the gap their body inherits
 * when it sets no `gap` of its own, and flex / grid previews as their default
 * gap — mirroring how the runtime threads the same value through `ctx.gutter`.
 */
const FormGapContext = createContext<number>(DEFAULT_STACK_GAP);
FormGapContext.displayName = "FormGapContext";

// The root document's append target is a constant — a single shared instance so
// the root StackBody's `useDroppable` registration never churns its `data` (the
// default `Object.is` compare) or recomputes its fallback id across renders.
const ROOT_TAIL_TARGET: DropZoneData = { zone: "root" };

const canvasCss = css({
  position: "relative",
  flex: 1,
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
  overflow: "auto",
  padding: `${globalCssVars.spacingXl} ${globalCssVars.spacingXxl}`,
  background: globalCssVars.colorBgLayout
});

const surfaceCss = css({
  position: "relative",
  // Fill the canvas: grow to the viewport height, never shrink below content
  // (so an overflowing form scrolls the canvas instead of being squashed).
  flex: "1 0 auto",
  // A column so the empty-state drop zone can grow to fill the whole sheet.
  display: "flex",
  flexDirection: "column",
  width: "100%",
  // Auto cross-axis margins center the surface only when it is narrower than
  // the canvas — i.e. in mobile mode, where `maxWidth` caps it at 414.
  margin: "0 auto",
  padding: globalCssVars.spacingXl,
  borderRadius: globalCssVars.borderRadiusLg,
  background: globalCssVars.colorBgContainer,
  // The sheet is the only elevated plane in the workspace (the side docks are
  // flat hairline columns), so its neutral, theme-correct shadow reads as the
  // focal document.
  boxShadow: globalCssVars.shadowSm
});

const bodyFillCss = css({
  // Root document only: grow so the blank area below the last row is part of
  // this body's fallback droppable — a drop anywhere down there appends to the
  // form. The grow is a no-op inside a container body (which sizes to content).
  flex: "1 0 auto"
});

const bodyAppendActiveCss = css({
  // The body-level fallback is the active drop target — the pointer missed every
  // precise zone (it is over a block's centre or the blank area). Signal "append
  // to the end of this region" with a faint wash plus an insertion bar drawn
  // right after the last row.
  background: `color-mix(in srgb, ${globalCssVars.colorPrimary} 4%, transparent)`,
  borderRadius: globalCssVars.borderRadius,

  "&::after": {
    content: "\"\"",
    display: "block",
    height: 3,
    margin: "6px 2px 1px",
    borderRadius: 2,
    background: globalCssVars.colorPrimary,
    boxShadow: `0 0 6px color-mix(in srgb, ${globalCssVars.colorPrimary} 45%, transparent)`
  }
});

// Hit area for a stack-gap zone: a band straddling a stacked block's top edge,
// so it sits in the Stack's flex gap above the block. Absolute (zero layout
// footprint) so the gap the user sees is exactly the Stack `gap`, not gap +
// zone. The visible mark is the centred {@link DropIndicator}.
const gapHitCss = css({
  position: "absolute",
  left: 0,
  right: 0,
  top: 0,
  height: 14,
  transform: "translateY(-50%)",
  zIndex: 1,
  pointerEvents: "none"
});

// A slot (inline or stacked) positions its zones against its own edges.
const slotCss = css({
  position: "relative"
});

// Hit area for a beside zone: a narrow band straddling a slot's left/right edge.
const besideHitCss = css({
  position: "absolute",
  top: 0,
  bottom: 0,
  width: 14,
  zIndex: 1,
  pointerEvents: "none"
});

const besideLeftCss = css({ left: -7 });
const besideRightCss = css({ right: -7 });

// A horizontal beside zone's `after` side straddles the slot's BOTTOM edge —
// gapHitCss alone anchors to the top (the `before` side, shared with stack gaps).
const gapBottomCss = css({
  top: "auto",
  bottom: 0,
  transform: "translateY(50%)"
});

const emptyZoneCss = css({
  display: "flex",
  // Fill the surface when the form is empty so the whole sheet is droppable.
  // The grow is a no-op inside a block container body (section/tabs/subform),
  // where minHeight keeps the familiar compact zone.
  flex: 1,
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: globalCssVars.spacingXs,
  minHeight: 160,
  padding: globalCssVars.spacingXl,
  border: `1px dashed ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadius,
  color: globalCssVars.colorTextTertiary,
  fontSize: globalCssVars.fontSize,
  textAlign: "center",
  transition: [
    `border-color ${globalCssVars.motionDurationFast} ${globalCssVars.motionEaseOut}`,
    `background ${globalCssVars.motionDurationFast} ${globalCssVars.motionEaseOut}`
  ].join(", "),

  // Direct child only: this sizes the zone's own headline glyph. A descendant
  // `& svg` would also capture any icon nested deeper (e.g. inside a button).
  "& > svg": { width: 22, height: 22 },

  "& > svg, & > span": {
    transition: `opacity ${globalCssVars.motionDurationFast} ${globalCssVars.motionEaseOut}`
  },

  // Placement mode: the drag ghost follows the pointer right over this zone, so
  // the hint copy underneath would jumble with the ghost's label. Recede it —
  // the tinted border/wash from `emptyActiveCss` already says "drop here".
  "[data-drag-active] & > svg, [data-drag-active] & > span": {
    opacity: 0.4
  }
});

const emptyActiveCss = css({
  // A calm "drop here" cue: tint only the border to the accent plus a faint
  // wash — matching the restrained gap / append affordances — instead of
  // flooding the whole zone with a solid primary fill.
  borderColor: globalCssVars.colorPrimary,
  background: `color-mix(in srgb, ${globalCssVars.colorPrimary} 6%, transparent)`,
  color: globalCssVars.colorTextSecondary
});

// Zero-footprint container boundary: a faint dashed outline so the flex
// region reads as a distinct layout area, with no padding or min-height — the
// flex body occupies exactly the box the runtime `FlexFlow` would, keeping
// design mode pixel-faithful to the preview. The outline hugs the true box;
// the block wrapper's own chrome floats 2px outside it, so the two stay
// visually layered. Drop comfort for an EMPTY flex is EmptyZone's job (an
// empty container renders nothing at runtime, so there is no layout to stay
// faithful to).
const flexPreviewCss = css({
  borderRadius: globalCssVars.borderRadius,
  outline: `1px dashed ${globalCssVars.colorBorderSecondary}`,
  outlineOffset: 0
});

const flexAppendActiveCss = css({
  outlineColor: globalCssVars.colorPrimary,
  background: `color-mix(in srgb, ${globalCssVars.colorPrimary} 4%, transparent)`
});

// Zero-footprint container boundary, same contract as `flexPreviewCss`.
// `display: grid` and the track template come from `gridContainerStyle`.
const gridPreviewCss = css({
  borderRadius: globalCssVars.borderRadius,
  outline: `1px dashed ${globalCssVars.colorBorderSecondary}`,
  outlineOffset: 0
});

/**
 * The design canvas. In edit mode it renders the schema tree as a vertical stack
 * of blocks, each wrapped in a {@link CanvasField}, interleaved with drop zones
 * (between blocks, beside blocks, and inside containers). In preview mode it
 * renders the live {@link FormRenderer}.
 *
 * The `DragDropProvider` lives in the editor shell so palette items and canvas
 * zones share one drag context.
 */
export function Canvas(): ReactElement {
  const schema = useFormEditorStore(s => s.schema);
  const viewMode = useFormEditorStore(s => s.viewMode);
  const device = useFormEditorStore(s => s.device);
  const storeApi = useFormEditorStoreApi();
  const previewRuntime = usePreviewRuntime();

  // The scroll container for the design surface — the selection-scroll hook
  // resolves `[data-node-id]` within it and lets `scrollIntoView` walk up to
  // this scroller (or the nested phone viewport in mobile mode).
  const canvasRef = useRef<HTMLDivElement>(null);

  useScrollSelectionIntoView(canvasRef);

  // Clicking the blank surface clears the current selection, reverting the
  // right properties panel to form-level settings (and dismissing its narrow
  // overlay).
  const handleSurfaceClick = (): void => {
    storeApi.getState().selectNode(null);
  };

  // The phone shell wraps the mobile design / preview surface. JSON view is a
  // side-by-side editor that needs the full width, so it stays on the plain
  // sheet even on mobile.
  const inPhoneFrame = device === "mobile" && viewMode !== "json";

  const surface = (
    <div
      css={inPhoneFrame ? phoneViewportCss : surfaceCss}
      data-device={device}
      data-testid="canvas-surface"
      onClick={handleSurfaceClick}
    >
      {renderSurface(viewMode, schema, device, previewRuntime)}
    </div>
  );

  return (
    <div ref={canvasRef} css={canvasCss}>
      {inPhoneFrame ? <PhoneFrame actions={<MobileActions />}>{surface}</PhoneFrame> : surface}
    </div>
  );
}

/**
 * Resolve the canvas body for the active view mode: the editable document tree
 * (`edit`), the live form (`preview`), or the JSON / render split (`json`).
 *
 * The edit document and the JSON split view are both kept alive inside an
 * {@link Activity} while another mode shows. For the edit tree that preserves
 * component state, DOM, and the render/reconciliation work of hundreds of
 * blocks (note it does NOT skip effect replay — Activity unmounts and remounts
 * every effect on hide/show, so dnd-kit still re-registers each draggable).
 * For the JSON view it preserves the draft buffer, so an unapplied hand edit
 * survives a round trip to 编辑/预览 instead of being silently discarded. The
 * preview stays fresh-mounted — its form state intentionally resets per visit.
 */
function renderSurface(viewMode: EditorViewMode, schema: FormSchema, device: PresentationDevice, runtime: PreviewRuntime): ReactElement {
  // Only the edit document needs the canvas-owned DataSourceProvider: its field
  // previews resolve their options without a FormRenderer, so a Select opened
  // live on the canvas shows real data-source options. Preview and JSON modes
  // render through FormRenderer, which mounts its own provider with the real
  // resolver + versions, so wrapping them here is dead weight.
  const editDocument = (
    <DataSourceProvider dataSources={schema.dataSources}>
      <EditDocument codeSetQueryFn={runtime.codeSetQueryFn} device={device} schema={schema} />
    </DataSourceProvider>
  );

  return (
    <>
      <Activity mode={viewMode === "edit" ? "visible" : "hidden"}>
        {/* The mobile design tree renders antd-mobile controls, so it needs the
            theme bridge / locale from MobileScope. Overlay containment stays off
            (the default): a tapped picker opens uncontained (a body-portaled
            full-screen sheet) and the user dismisses it to resume dragging — a
            normal modal flow. Penning it into the phone would need a promoting
            transform that re-bases the drag ghost's fixed coordinates, so edit
            mode skips it; only the preview surface (no dragging) contains overlays. */}
        {device === "mobile" ? <MobileScope>{editDocument}</MobileScope> : editDocument}
      </Activity>

      {viewMode === "preview"
        ? (
            // No `containOverlays`: in the phone frame the overlay container is
            // supplied externally (the shell's screen) so masks cover the whole
            // screen; a bare mobile preview elsewhere keeps native behavior.
            <FormRenderer
              codeSetQueryFn={runtime.codeSetQueryFn}
              device={device}
              evaluationContext={runtime.evaluationContext}
              evaluators={runtime.evaluators}
              schema={schema}
              services={runtime.services}
            />
          )
        : null}

      <Activity mode={viewMode === "json" ? "visible" : "hidden"}>
        <Suspense fallback={<SurfaceLoading />}>
          <JsonSplitView device={device} runtime={runtime} schema={schema} />
        </Suspense>
      </Activity>
    </>
  );
}

/**
 * The editable design document for the active device. An undesigned device (only
 * mobile can reach this) shows the seed state; otherwise the device's own block
 * tree renders through {@link StackBody}.
 */
/**
 * The code sets the edit document's fields read, with an identity that only
 * changes when the set does: the layer is a new object on every edit, and the
 * dictionary load below it need not see one.
 */
function useCanvasCodeSets(layer: PresentationLayer | undefined): string[] {
  const codeSets = useMemo(() => layer === undefined ? [] : collectCodeSets(layer), [layer]);
  const stableRef = useRef(codeSets);

  if (!isShallowEqual(stableRef.current, codeSets)) {
    stableRef.current = codeSets;
  }

  return stableRef.current;
}

function EditDocument({
  codeSetQueryFn,
  device,
  schema
}: {
  codeSetQueryFn?: CodeSetQueryFn;
  device: PresentationDevice;
  schema: FormSchema;
}): ReactElement {
  const layer = resolvePresentation(schema, device);
  // Memoized so the provider value is a stable primitive (a fresh resolve each
  // render would, per the context-value lint rule, look like a new construction).
  const formGap = useMemo(() => resolveStackGap(layer?.gap, DEFAULT_STACK_GAP), [layer?.gap]);
  const codeSets = useCanvasCodeSets(layer);

  if (layer === undefined) {
    return <MobileSeedState />;
  }

  return (
    <CodeSetProvider codeSets={codeSets} queryFn={codeSetQueryFn}>
      <FormGapContext value={formGap}>
        <StackBody fill blocks={layer.children} tailTarget={ROOT_TAIL_TARGET} />
      </FormGapContext>
    </CodeSetProvider>
  );
}

/**
 * One precise drop zone: a single `useDroppable` plus a single
 * {@link DropIndicator}, positioned by its descriptor's orientation (a row gap
 * in the document flow, or a beside band straddling a slot edge). All canvas
 * insertion points render through this one component, so they share one
 * collision contract and one visual mark.
 */
function Zone({ descriptor }: { descriptor: DropZoneDescriptor }): ReactElement {
  const { isDropTarget, ref } = useDroppable({
    id: descriptor.id,
    type: FIELD_DRAG_TYPE,
    accept: descriptor.accept ?? FIELD_DRAG_TYPE,
    collisionPriority: descriptor.priority,
    data: descriptor.data
  });

  const side = descriptor.data.zone === "beside" ? descriptor.data.side : undefined;

  return (
    <div
      ref={ref}
      data-testid="drop-zone"
      css={[
        descriptor.orientation === "vertical" ? besideHitCss : gapHitCss,
        descriptor.orientation === "vertical" && side === "before" && besideLeftCss,
        descriptor.orientation === "vertical" && side === "after" && besideRightCss,
        descriptor.orientation === "horizontal" && side === "after" && gapBottomCss
      ]}
    >
      <DropIndicator isActive={isDropTarget} orientation={descriptor.orientation} />
    </div>
  );
}

/**
 * The empty-state drop target for a body with no rows/slots. Its droppable
 * carries the body's append target so a drop lands at the start of the region.
 * A table subform passes its column `accept` predicate and a column-specific
 * `hint`, so an empty table invites only field columns.
 */
function EmptyZone({
  accept,
  disabled,
  hint,
  tailTarget
}: { accept?: DropZoneAccept; disabled: boolean; hint?: string; tailTarget: DropZoneData }): ReactElement {
  const { isDropTarget, ref } = useDroppable({
    id: dropZoneId(tailTarget),
    type: FIELD_DRAG_TYPE,
    accept: accept ?? FIELD_DRAG_TYPE,
    collisionPriority: CollisionPriority.Low,
    disabled,
    data: tailTarget
  });

  return (
    <div ref={ref} css={[emptyZoneCss, isDropTarget && emptyActiveCss]}>
      <EditorIcon name="mouse-pointer-2" />
      <span>{hint ?? "从左侧拖入组件，或双击组件追加到此处"}</span>
    </div>
  );
}

interface StackBodyProps {
  blocks: Block[];
  /**
   * Drop data for the body's append target — used by both the empty-state zone
   * and the body-level fallback. Appends to this body (root or container).
   */
  tailTarget: DropZoneData;
  /**
   * Grow to fill the available height. Set on the root document so the blank
   * area below the last block joins the fallback droppable; left off for
   * container bodies, which size to their content.
   */
  fill?: boolean;
  /**
   * This body's own vertical gap. Omitted (the root document) means inherit the
   * form-level gap from {@link FormGapContext}.
   */
  gap?: GapScale;
}

/**
 * A vertical container body (root document, section, tabs, subform): a stack-gap
 * {@link Zone} before each block, and a body-level fallback that appends on a
 * drop that misses every precise zone. While an ancestor block is being dragged
 * ({@link SubtreeDraggingContext}), this body is inside the drag ghost, so it
 * renders no zones and disables its fallback — nothing inside the dragged subtree
 * is a valid target.
 */
function StackBody({
  blocks,
  fill = false,
  gap,
  tailTarget
}: StackBodyProps): ReactElement {
  const formGap = use(FormGapContext);
  const suppressed = use(SubtreeDraggingContext);
  const { isDropTarget, ref } = useDroppable({
    id: fallbackDropZoneId(tailTarget),
    type: FIELD_DRAG_TYPE,
    accept: FIELD_DRAG_TYPE,
    collisionPriority: CollisionPriority.Lowest,
    disabled: suppressed,
    data: tailTarget
  });

  if (blocks.length === 0) {
    return <EmptyZone disabled={suppressed} tailTarget={tailTarget} />;
  }

  // This body's own gap, else the inherited form-level gap — the same resolution
  // the runtime applies through `ctx.gutter`.
  const gapPx = resolveStackGap(gap, formGap);

  return (
    <Stack ref={ref} css={[{ [STACK_GAP_VAR]: `${gapPx}px` }, fill && bodyFillCss, isDropTarget && bodyAppendActiveCss]} gap={gapPx}>
      {/* eslint-disable-next-line @typescript-eslint/no-use-before-define -- forward reference in recursive component rendering */}
      {blocks.map(block => <StackSlot key={block.id} block={block} />)}
    </Stack>
  );
}

// Deliberately NO `content-visibility` here: it implies paint containment,
// which clips every descendant painting outside the slot's box — and the
// block's floating action bar rises above the wrapper (`ACTION_BAR_RISE`), i.e.
// outside this box. The offscreen-skip optimization lives on the leaf
// preview shield instead (see canvas-field.tsx), where the actual render
// weight is and where nothing escapes the contained box.
const stackSlotCss = css({
  position: "relative"
});

interface StackSlotProps {
  block: Block;
}

/**
 * One stacked slot: the gap drop zone above the block plus the block itself.
 * Memoized by block reference so a property keystroke re-renders only the
 * edited block's slot — every other slot (zone wrapper included) bails, which
 * matters at hundreds of blocks.
 */
const StackSlot = memo(({ block }: StackSlotProps): ReactElement => {
  const suppressed = use(SubtreeDraggingContext);

  return (
    <div css={stackSlotCss}>
      {suppressed ? null : <Zone descriptor={stackGapDescriptor(block.id)} />}

      {/* Size/place the block per its stack slot when set — wrapping only the
          block, never the full-width drop Zone above, so drop targets stay the
          whole row even when the block is narrowed and aligned. */}
      {block.stack
        ? (
            <div style={stackSlotStyle(block.stack)}>
              {/* eslint-disable-next-line @typescript-eslint/no-use-before-define -- forward reference in recursive component rendering */}
              <EditorBlock block={block} />
            </div>
          )
        // eslint-disable-next-line @typescript-eslint/no-use-before-define -- forward reference in recursive component rendering
        : <EditorBlock block={block} />}
    </div>
  );
});

StackSlot.displayName = "StackSlot";

interface InlineBody {
  ref: (element: Element | null) => void;
  isDropTarget: boolean;
  isEmpty: boolean;
  suppressed: boolean;
  slots: ReactNode;
}

/**
 * Shared wiring for an inline container body (flex / grid): the body-level
 * append fallback plus the flattened slots, each carrying its beside
 * {@link Zone}s (the N+1 dedup is owned by {@link inlineSlots}). The container
 * chrome differs per type, so the caller renders its own element and attaches
 * `ref` / `isDropTarget`. Zones are children of the slot wrapper (siblings of the
 * draggable {@link CanvasField}), so they never travel with a dragged slot; when
 * an ancestor is dragging they are dropped entirely.
 */
function useInlineBody(
  blocks: Block[],
  tailTarget: DropZoneData,
  slotStyle: (block: Block) => CSSProperties,
  orientation: ZoneOrientation = "vertical"
): InlineBody {
  const suppressed = use(SubtreeDraggingContext);
  const { isDropTarget, ref } = useDroppable({
    id: fallbackDropZoneId(tailTarget),
    type: FIELD_DRAG_TYPE,
    accept: FIELD_DRAG_TYPE,
    collisionPriority: CollisionPriority.Lowest,
    disabled: suppressed,
    data: tailTarget
  });

  // EditorBlock (memo by block reference) is the cell body, mirroring the
  // runtime side's per-cell memo: a property keystroke inside a grid/flex
  // re-renders only the edited cell, not every sibling.
  const slots = inlineSlots(blocks, orientation).map(slot => (
    <div key={slot.block.id} css={slotCss} style={slotStyle(slot.block)}>
      {/* eslint-disable-next-line @typescript-eslint/no-use-before-define -- forward reference in recursive component rendering */}
      <EditorBlock block={slot.block} />
      {suppressed ? null : slot.beside.map(zone => <Zone key={zone.id} descriptor={zone} />)}
    </div>
  ));

  return {
    ref,
    isDropTarget,
    isEmpty: blocks.length === 0,
    suppressed,
    slots
  };
}

function EditorBlockBase({ block }: { block: Block }): ReactElement {
  return (
    <CanvasField block={block}>
      <BlockContent block={block} />
    </CanvasField>
  );
}

// Memoized by block reference: mutate.ts shares structure so an unchanged block
// keeps its identity across edits, letting a single property keystroke re-render
// only the edited branch instead of every block on the canvas.
const EditorBlock = memo(EditorBlockBase);

/**
 * A leaf field preview on the edit canvas. Holds a THROWAWAY local value so the
 * preview actually responds: typing into an input or picking a Select option
 * reflects on the canvas, and a data-bound Select opened here shows its real
 * options. The value never touches the schema and resets when a device /
 * view-mode switch remounts the tree — design previews must not mutate form data.
 * Editor shortcuts already bail while a control is focused, so live inputs never
 * trigger delete/undo (see use-editor-shortcuts).
 */
function LeafFieldPreview({ block }: { block: FormField }): ReactElement {
  const [value, setValue] = useState<unknown>();

  // Canvas-scoped dom id: the kept-alive edit document coexists with the
  // preview's FormRenderer in the DOM, and the runtime owns `field-<id>` —
  // sharing it would duplicate ids and break the preview's label wiring.
  return (
    <FormFieldRenderer
      domId={`canvas-field-${block.id}`}
      field={block}
      value={value}
      onChange={setValue}
    />
  );
}

function BlockContent({ block }: { block: Block }): ReactElement {
  // Narrowing first (instead of routing leaves through the switch `default`)
  // makes the container switch compile-forced complete: a sixth container
  // variant fails the `assertNever` below rather than silently rendering as a
  // leaf field with no registered renderer.
  if (!isContainerNode(block)) {
    return <LeafFieldPreview block={block} />;
  }

  switch (block.type) {
    case "section": {
      return <SectionPreview section={block} />;
    }

    case "tabs": {
      return <TabsPreview tabs={block} />;
    }

    case "subform": {
      return <SubformPreview subform={block} />;
    }

    case "flex": {
      return <FlexPreview flex={block} />;
    }

    case "grid": {
      return <GridPreview grid={block} />;
    }

    default: {
      return assertNever(block);
    }
  }
}

function SectionPreview({ section }: { section: SectionNode }): ReactElement {
  const chrome = useContainerChrome();
  const fallbackTitle = section.variant === "collapse" ? "折叠面板" : "卡片";
  const defaultCollapsed = section.variant === "collapse" ? section.defaultCollapsed : undefined;
  const tailTarget = useMemo<DropZoneData>(() => {
    return { zone: "container", containerId: section.id };
  }, [section.id]);

  return (
    <chrome.Section defaultCollapsed={defaultCollapsed} title={section.title ?? fallbackTitle} variant={section.variant}>
      <StackBody blocks={section.children} gap={section.gap} tailTarget={tailTarget} />
    </chrome.Section>
  );
}

function TabsPreview({ tabs }: { tabs: TabsNode }): ReactElement {
  const chrome = useContainerChrome();
  // Memoized on the tabs node: each tab body's append target carries the tab
  // index, so the list is rebuilt only when the tabs node itself changes
  // (structural sharing keeps it stable across unrelated edits) rather than
  // minting fresh `tailTarget` literals — and their droppable data — every render.
  const items: ChromeTabItem[] = useMemo(
    () => tabs.tabs.map((tab, index) => {
      return {
        children: (
          <StackBody
            blocks={tab.children}
            gap={tabs.gap}
            tailTarget={{
              zone: "container",
              containerId: tabs.id,
              tabIndex: index
            }}
          />
        ),
        key: tab.id,
        label: tab.label
      };
    }),
    [tabs]
  );

  return <chrome.Tabs items={items} />;
}

function SubformPreview({ subform }: { subform: SubformNode }): ReactElement {
  const device = useFormEditorStore(s => s.device);

  // Mirror the runtime `SubformFlow`: the `table` variant renders as a real
  // column table on PC, but degrades to the stacked card layout on mobile.
  // Keeping the same gate means the canvas shows exactly what each device
  // renders — drag in columns, see a table, instead of a stack that silently
  // becomes one at runtime.
  if (subform.variant === "table" && device === "pc") {
    return <SubformTablePreview subform={subform} />;
  }

  return <SubformStackPreview subform={subform} />;
}

const fixedPreviewBannerCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 6,
  marginBottom: 10,
  padding: "8px 10px",
  borderRadius: globalCssVars.borderRadius,
  border: `1px dashed ${globalCssVars.colorBorderSecondary}`,
  background: globalCssVars.colorFillQuaternary,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextSecondary
});

const fixedPreviewItemsCss = css({
  display: "flex",
  flexWrap: "wrap",
  gap: 6
});

const fixedPreviewChipCss = css({
  padding: "2px 8px",
  borderRadius: globalCssVars.borderRadiusSm,
  background: globalCssVars.colorBgContainer,
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  color: globalCssVars.colorText,
  fontSize: globalCssVars.fontSizeSm
});

const fixedPreviewGroupCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 4
});

const fixedPreviewGroupLabelCss = css({
  fontSize: globalCssVars.fontSizeSm,
  fontWeight: 600,
  color: globalCssVars.colorText
});

const fixedPreviewMutedChipCss = css({
  padding: "2px 8px",
  borderRadius: globalCssVars.borderRadiusSm,
  background: globalCssVars.colorBgContainer,
  border: `1px dashed ${globalCssVars.colorBorderSecondary}`,
  color: globalCssVars.colorTextTertiary,
  fontSize: globalCssVars.fontSizeSm,
  fontStyle: "italic"
});

const subformFixedRowCss = css({
  display: "flex",
  alignItems: "stretch",
  borderTop: `1px solid ${globalCssVars.colorBorderSecondary}`
});

const subformFixedRowPlainCss = css({
  display: "flex",
  alignItems: "stretch"
});

const subformFixedCellTopBorderCss = css({
  borderTop: `1px solid ${globalCssVars.colorBorderSecondary}`
});

const subformFixedGroupColCss = css({
  padding: "8px 12px",
  fontSize: globalCssVars.fontSizeSm,
  fontWeight: 500,
  color: globalCssVars.colorText,
  background: globalCssVars.colorFillQuaternary,
  lineHeight: 1.5,
  wordBreak: "break-word"
});

const subformFixedGroupTitleRowCss = css({
  padding: "6px 12px",
  fontSize: globalCssVars.fontSizeSm,
  fontWeight: 600,
  color: globalCssVars.colorText,
  background: globalCssVars.colorFillQuaternary,
  borderTop: `1px solid ${globalCssVars.colorBorderSecondary}`
});

const subformFixedHeaderCellCss = css({
  padding: "8px 12px",
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorText,
  lineHeight: 1.5,
  wordBreak: "break-word"
});

const subformFixedPlaceholderCss = css({
  padding: "8px 12px",
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary,
  fontStyle: "italic"
});

const subformFixedFooterCss = css({
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  marginTop: 8,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

const MAX_CANVAS_FIXED_ROWS = 8;

interface SourcePreview {
  kind: "real" | "remote" | "loading";
  sourceTag: string;
  labels: string[];
}

interface CanvasFixedGroupPreview {
  key: string;
  label: string;
  kind: "real" | "remote" | "loading";
  labels: string[];
}

type CanvasFixedRowPreview
  = | {
    mode: "single";
    kind: "real" | "remote" | "loading";
    sourceTag: string;
    labels: string[];
  }
  | {
    mode: "grouped";
    sourceTag: string;
    groups: CanvasFixedGroupPreview[];
    totalRows: number;
  };

function previewOptionSource(
  source: FieldOptionSource,
  dataSources: readonly FormDataSource[] | undefined,
  codeSets: ReturnType<typeof useCodeSetState>
): SourcePreview {
  switch (source.kind) {
    case "static": {
      return {
        kind: "real",
        sourceTag: `静态 ${source.options.length} 项`,
        labels: source.options.map(item => item.label)
      };
    }

    case "ref": {
      const staticItems = resolveStaticOptionSource(source, dataSources);

      if (staticItems !== undefined) {
        return {
          kind: "real",
          sourceTag: `静态 ${staticItems.length} 项`,
          labels: staticItems.map(item => item.label)
        };
      }

      const referenced = dataSources?.find(entry => entry.id === source.dataSourceId);

      if (referenced?.kind === "remote") {
        return {
          kind: "remote",
          sourceTag: "远程数据源（运行时加载）",
          labels: ["运行时加载 · 示例行 1", "运行时加载 · 示例行 2"]
        };
      }

      return {
        kind: "real",
        sourceTag: "未配置行项目",
        labels: []
      };
    }

    case "codeSet": {
      if (source.codeSet.trim().length === 0) {
        return {
          kind: "real",
          sourceTag: "数据字典（未选择）",
          labels: []
        };
      }

      if (codeSets.loading) {
        return {
          kind: "loading",
          sourceTag: `数据字典 ${source.codeSet} 加载中…`,
          labels: []
        };
      }

      const items = codeSets.options?.[source.codeSet] ?? [];

      return {
        kind: "real",
        sourceTag: `数据字典 · ${source.codeSet}（${items.length} 项）`,
        labels: items.map(item => item.label)
      };
    }

    case "remote": {
      return {
        kind: "remote",
        sourceTag: "远程接口（运行时加载）",
        labels: ["运行时加载 · 示例行 1", "运行时加载 · 示例行 2"]
      };
    }

    default: {
      return assertNever(source);
    }
  }
}

function useCanvasFixedRowPreview(subform: SubformNode): CanvasFixedRowPreview | null {
  const dataSources = useFormEditorStore(state => state.schema.dataSources);
  const codeSets = useCodeSetState();

  if (!isFixedSubform(subform)) {
    return null;
  }

  switch (subform.rows.rowSource.kind) {
    case "single": {
      const single = previewOptionSource(subform.rows.rowSource.dataSource, dataSources, codeSets);

      return {
        mode: "single",
        ...single
      };
    }

    case "grouped": {
      const groups: CanvasFixedGroupPreview[] = [];
      let totalRealItems = 0;
      let totalRows = 0;
      let hasRemote = false;
      let hasLoading = false;

      for (const [index, group] of subform.rows.rowSource.groups.entries()) {
        const preview = previewOptionSource(group.dataSource, dataSources, codeSets);
        const label = group.label.trim().length > 0 ? group.label : `分组 ${index + 1}`;

        if (preview.kind === "remote") {
          hasRemote = true;
        } else if (preview.kind === "loading") {
          hasLoading = true;
        } else {
          totalRealItems += preview.labels.length;
        }

        totalRows += preview.labels.length > 0 ? preview.labels.length : 1;
        groups.push({
          key: `${index}-${group.value}`,
          label,
          kind: preview.kind,
          labels: preview.labels
        });
      }

      let sourceTag: string;

      if (groups.length === 0) {
        sourceTag = "未配置分组";
      } else if (hasLoading) {
        sourceTag = `${groups.length} 组（加载中…）`;
      } else if (hasRemote) {
        sourceTag = `${groups.length} 组（含运行时加载）`;
      } else {
        sourceTag = `${groups.length} 组 · 共 ${totalRealItems} 项`;
      }

      return {
        mode: "grouped",
        sourceTag,
        groups,
        totalRows
      };
    }

    default: {
      return assertNever(subform.rows.rowSource);
    }
  }
}

interface PreviewTableRow {
  label: string;
  placeholder: boolean;
}

interface VisiblePreviewGroup {
  key: string;
  label: string;
  rows: PreviewTableRow[];
}

function sliceCanvasPreviewGroups(groups: readonly CanvasFixedGroupPreview[]): VisiblePreviewGroup[] {
  const visible: VisiblePreviewGroup[] = [];
  let shown = 0;

  for (const group of groups) {
    if (shown >= MAX_CANVAS_FIXED_ROWS) {
      break;
    }

    let candidates: PreviewTableRow[];

    if (group.kind === "loading") {
      candidates = [{ label: "加载中…", placeholder: true }];
    } else if (group.labels.length === 0) {
      candidates = [{ label: "暂无行项目", placeholder: true }];
    } else {
      candidates = group.labels.map(label => {
        return { label, placeholder: group.kind === "remote" };
      });
    }

    const taken = candidates.slice(0, MAX_CANVAS_FIXED_ROWS - shown);

    shown += taken.length;
    visible.push({
      key: group.key,
      label: group.label,
      rows: taken
    });
  }

  return visible;
}

function canvasFixedPreviewOverflowCount(preview: CanvasFixedRowPreview): number {
  switch (preview.mode) {
    case "single": {
      return preview.kind === "real" && preview.labels.length > MAX_CANVAS_FIXED_ROWS
        ? preview.labels.length - MAX_CANVAS_FIXED_ROWS
        : 0;
    }

    case "grouped": {
      return preview.totalRows > MAX_CANVAS_FIXED_ROWS
        ? preview.totalRows - MAX_CANVAS_FIXED_ROWS
        : 0;
    }

    default: {
      return assertNever(preview);
    }
  }
}

function formatCanvasFixedPreviewCaption(preview: CanvasFixedRowPreview): string {
  const overflowCount = canvasFixedPreviewOverflowCount(preview);

  return overflowCount > 0
    ? `固定行 · ${preview.sourceTag}（画布仅预览前 ${MAX_CANVAS_FIXED_ROWS} 项，另有 ${overflowCount} 项）`
    : `固定行 · ${preview.sourceTag}`;
}

function SubformStackPreview({ subform }: { subform: SubformNode }): ReactElement {
  const chrome = useContainerChrome();
  const tailTarget = useMemo<DropZoneData>(() => {
    return { zone: "container", containerId: subform.id };
  }, [subform.id]);
  const fixedPreview = useCanvasFixedRowPreview(subform);

  return (
    <chrome.Subform title={subform.label ?? "子表单"}>
      {fixedPreview
        ? (
            <div css={fixedPreviewBannerCss}>
              <span>{formatCanvasFixedPreviewCaption(fixedPreview)}</span>

              {fixedPreview.mode === "single" && fixedPreview.kind === "real" && fixedPreview.labels.length > 0
                ? (
                    <div css={fixedPreviewItemsCss}>
                      {fixedPreview.labels.slice(0, MAX_CANVAS_FIXED_ROWS).map((label, index) => <span key={`${index}-${label}`} css={fixedPreviewChipCss}>{label}</span>)}
                    </div>
                  )
                : null}

              {fixedPreview.mode === "grouped" && fixedPreview.groups.length > 0
                ? sliceCanvasPreviewGroups(fixedPreview.groups).map(group => (
                    <div key={group.key} css={fixedPreviewGroupCss}>
                      <span css={fixedPreviewGroupLabelCss}>{group.label}</span>

                      <div css={fixedPreviewItemsCss}>
                        {group.rows.map((row, index) => (
                          <span key={`${index}-${row.label}`} css={row.placeholder ? fixedPreviewMutedChipCss : fixedPreviewChipCss}>
                            {row.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                : null}
            </div>
          )
        : null}

      <StackBody blocks={subform.template} gap={subform.variant === "stack" ? subform.gap : undefined} tailTarget={tailTarget} />
    </chrome.Subform>
  );
}

// Horizontally scroll wide tables inside the subform card while reserving the
// action bar's rise as top headroom (pulled back via negative margin) so each
// column's bar is never clipped by the scroll container.
const subformTableScrollCss = css({
  overflowX: "auto",
  paddingTop: ACTION_BAR_RISE,
  marginTop: -ACTION_BAR_RISE
});

const subformTableCss = css({
  // No `overflow: hidden`: each column's floating action bar rises above its
  // header, so clipping would swallow it. `fit-content` with
  // `minWidth: 100%` keeps the outer border wrapped around every column even
  // when wide tables scroll horizontally.
  width: "fit-content",
  minWidth: "100%",
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadius
});

const subformTableActiveCss = css({
  background: `color-mix(in srgb, ${globalCssVars.colorPrimary} 4%, transparent)`
});

const subformTableRowCss = css({
  display: "flex",
  alignItems: "stretch"
});

// A column slot: relative so its beside zones straddle its own edges, and a
// right hairline so the columns read as a ruled table.
const subformTableColCss = css({
  position: "relative",
  flex: "1 1 0",
  minWidth: 132,
  borderRight: `1px solid ${globalCssVars.colorBorderSecondary}`
});

/**
 * Inline sizing for a table-subform column with a fixed `columnWidth` — pins the
 * slot to that pixel width instead of the auto `flex: 1 1 0` default, mirroring
 * the runtime table column width. Returns `undefined` (auto) when the column
 * carries no width.
 */
function subformColumnWidthStyle(width: number | undefined): CSSProperties | undefined {
  return typeof width === "number"
    ? {
        flex: `0 0 ${width}px`,
        width,
        minWidth: width
      }
    : undefined;
}

const subformColumnCss = css({
  display: "flex",
  flexDirection: "column",
  height: "100%"
});

const subformColumnHeaderCss = css({
  display: "flex",
  alignItems: "center",
  gap: 4,
  padding: "8px 12px",
  fontSize: globalCssVars.fontSizeSm,
  fontWeight: 600,
  color: globalCssVars.colorText,
  background: globalCssVars.colorFillQuaternary,
  borderBottom: `1px solid ${globalCssVars.colorBorderSecondary}`
});

const subformColumnHeaderOnlyCss = css({
  flex: 1,
  borderBottom: "none"
});

const subformAppendHeaderCss = css({
  background: globalCssVars.colorFillQuaternary
});

const subformColumnTitleCss = css({
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis"
});

const subformColumnRequiredCss = css({
  flexShrink: 0,
  color: globalCssVars.colorError
});

const subformColumnCellCss = css({
  flex: 1,
  padding: 8
});

// The trailing "drop a column here" affordance — a dashed cell so the table
// reads as having room for more columns, mirroring the empty-zone invitation.
const subformAppendColCss = css({
  display: "flex",
  flexShrink: 0,
  alignItems: "center",
  justifyContent: "center",
  gap: 4,
  width: 108,
  padding: 8,
  color: globalCssVars.colorTextTertiary,
  fontSize: globalCssVars.fontSizeSm,

  "& svg": { width: 14, height: 14 }
});

// A static echo of the runtime add-row button, so the design table reads like
// the live one. Decorative only — row data is never entered on the canvas.
const subformAddRowCss = css({
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  marginTop: 8,
  padding: "4px 12px",
  color: globalCssVars.colorTextTertiary,
  fontSize: globalCssVars.fontSizeSm,
  border: `1px dashed ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadius,

  "& svg": { width: 14, height: 14 }
});

/**
 * Design-time table for a `table`-variant subform: each keyed leaf template
 * field is a column (header = its label, body = a disabled sample editor), so
 * the canvas matches the runtime inline-editable table. Columns are selected,
 * dragged to reorder, and dropped in just like any block; the column drop zones
 * carry a {@link makeColumnAccept} predicate so only keyed leaf fields can land
 * — containers and display / action blocks are turned away at the affordance.
 * Non-column template blocks (only reachable via a stack→table toggle or JSON)
 * are skipped, exactly as the runtime drops them.
 */
function SubformTablePreview({ subform }: { subform: TableSubform }): ReactElement {
  const chrome = useContainerChrome();
  const registry = useFieldRegistry();
  const storeApi = useFormEditorStoreApi();
  const suppressed = use(SubtreeDraggingContext);

  const tailTarget = useMemo<DropZoneData>(() => {
    return { zone: "container", containerId: subform.id };
  }, [subform.id]);

  // The accept predicate reads the live layer lazily (only fired during a drag),
  // so the table preview never subscribes to the whole schema. The table renders
  // PC-only, so the layer is always the PC presentation.
  const accept = useMemo<DropZoneAccept>(
    () => source => makeColumnAccept(registry, resolvePresentation(storeApi.getState().schema, "pc"))(source),
    [registry, storeApi]
  );

  const { isDropTarget, ref } = useDroppable({
    id: fallbackDropZoneId(tailTarget),
    type: FIELD_DRAG_TYPE,
    accept,
    collisionPriority: CollisionPriority.Lowest,
    disabled: suppressed,
    data: tailTarget
  });

  const columns = subform.template.filter(block => isTableColumnField(block));
  const fixed = isFixedSubform(subform) ? subform.rows : undefined;
  const fixedPreview = useCanvasFixedRowPreview(subform);
  const dynamic = getDynamicSubformRows(subform);

  if (columns.length === 0) {
    return (
      <chrome.Subform title={subform.label ?? "子表单"}>
        {fixedPreview ? <div css={subformFixedFooterCss}>{`固定行 · ${fixedPreview.sourceTag}`}</div> : null}
        <EmptyZone accept={accept} disabled={suppressed} hint="从左侧拖入字段作为表格列" tailTarget={tailTarget} />
      </chrome.Subform>
    );
  }

  const inline = inlineSlots(columns);
  const itemTitle = fixed ? fixedRowItemTitle(fixed) : "";
  const groupedSource = fixed?.rowSource.kind === "grouped" ? fixed.rowSource : undefined;
  const singlePreview = fixedPreview?.mode === "single" ? fixedPreview : undefined;
  const groupedPreview = fixedPreview?.mode === "grouped" ? fixedPreview : undefined;
  const previewRows = singlePreview && singlePreview.kind !== "loading"
    ? singlePreview.labels.slice(0, MAX_CANVAS_FIXED_ROWS)
    : [];
  const firstRowLabel = singlePreview?.kind === "loading"
    ? "加载中…"
    : (previewRows[0] ?? "暂无行项目");
  const extraRows = previewRows.slice(1);
  const isRemotePreview = singlePreview?.kind === "remote";
  const visibleGroups = groupedPreview ? sliceCanvasPreviewGroups(groupedPreview.groups) : [];

  const renderGroupedBody = (): ReactNode => {
    if (!fixed || !groupedSource) {
      return null;
    }

    if (visibleGroups.length === 0) {
      return (
        <div aria-hidden css={subformFixedRowCss}>
          <div css={subformFixedPlaceholderCss}>暂无分组</div>
        </div>
      );
    }

    const { display } = groupedSource.group;

    switch (display.kind) {
      case "column": {
        return visibleGroups.flatMap(group => group.rows.map((row, rowIndex) => (
          <div key={`${group.key}-${rowIndex}`} aria-hidden css={subformFixedRowPlainCss}>
            <div
              style={subformColumnWidthStyle(display.width)}
              css={[
                subformTableColCss,
                subformFixedGroupColCss,
                rowIndex === 0 && subformFixedCellTopBorderCss
              ]}
            >
              {rowIndex === 0 ? group.label : null}
            </div>

            <div css={[subformTableColCss, subformFixedCellTopBorderCss]} style={subformColumnWidthStyle(fixed.item.width)}>
              <div css={row.placeholder ? subformFixedPlaceholderCss : subformFixedHeaderCellCss}>
                {row.label}
              </div>
            </div>

            {columns.map(field => (
              <div key={field.id} css={[subformTableColCss, subformFixedCellTopBorderCss]} style={subformColumnWidthStyle(field.columnWidth)}>
                <div css={subformColumnCellCss}>
                  <SampleCell field={field} />
                </div>
              </div>
            ))}

            <div css={[subformAppendColCss, subformFixedCellTopBorderCss]} />
          </div>
        )));
      }

      case "row": {
        return visibleGroups.map(group => (
          <Fragment key={group.key}>
            <div aria-hidden css={subformFixedGroupTitleRowCss}>
              {group.label}
            </div>

            {group.rows.map((row, rowIndex) => (
              <div key={`${group.key}-${rowIndex}`} aria-hidden css={subformFixedRowCss}>
                <div css={subformTableColCss} style={subformColumnWidthStyle(fixed.item.width)}>
                  <div css={row.placeholder ? subformFixedPlaceholderCss : subformFixedHeaderCellCss}>
                    {row.label}
                  </div>
                </div>

                {columns.map(field => (
                  <div key={field.id} css={subformTableColCss} style={subformColumnWidthStyle(field.columnWidth)}>
                    <div css={subformColumnCellCss}>
                      <SampleCell field={field} />
                    </div>
                  </div>
                ))}

                <div css={subformAppendColCss} />
              </div>
            ))}
          </Fragment>
        ));
      }

      default: {
        return assertNever(display);
      }
    }
  };

  return (
    <chrome.Subform title={subform.label ?? "子表单"}>
      <div css={subformTableScrollCss}>
        <div ref={ref} css={[subformTableCss, isDropTarget && subformTableActiveCss]}>
          <div css={subformTableRowCss}>
            {groupedSource?.group.display.kind === "column"
              ? (
                  <div css={subformTableColCss} style={subformColumnWidthStyle(groupedSource.group.display.width)}>
                    <div css={subformColumnCss}>
                      <div css={[subformColumnHeaderCss, subformColumnHeaderOnlyCss]}>
                        <span css={subformColumnTitleCss}>{fixedRowGroupTitle(groupedSource.group)}</span>
                      </div>
                    </div>
                  </div>
                )
              : null}

            {fixed
              ? (
                  <div css={subformTableColCss} style={subformColumnWidthStyle(fixed.item.width)}>
                    <div css={subformColumnCss}>
                      <div css={[subformColumnHeaderCss, Boolean(groupedSource) && subformColumnHeaderOnlyCss]}>
                        <span css={subformColumnTitleCss}>{itemTitle}</span>
                      </div>

                      {groupedSource
                        ? null
                        : (
                            <div css={isRemotePreview || previewRows.length === 0 ? subformFixedPlaceholderCss : subformFixedHeaderCellCss}>
                              {firstRowLabel}
                            </div>
                          )}
                    </div>
                  </div>
                )
              : null}

            {columns.map((field, index) => {
              const beside = inline[index]?.beside ?? [];

              return (
                <div key={field.id} css={subformTableColCss} style={subformColumnWidthStyle(field.columnWidth)}>
                  <CanvasField block={field}>
                    <SubformColumn field={field} headerOnly={Boolean(groupedSource)} />
                  </CanvasField>

                  {/* Layer the column-eligibility test over the zone's built-in
                    self-anchor suppression rather than replacing it. */}
                  {suppressed ? null : beside.map(zone => <Zone key={zone.id} descriptor={{ ...zone, accept: composeAccept(zone.accept, accept) }} />)}
                </div>
              );
            })}

            <div aria-hidden css={[subformAppendColCss, Boolean(groupedSource) && subformAppendHeaderCss]}>
              <EditorIcon name="plus" />
              <span>拖入列</span>
            </div>
          </div>

          {groupedSource
            ? renderGroupedBody()
            : fixed
              ? extraRows.map((label, rowIndex) => (
                  <div key={`${rowIndex}-${label}`} aria-hidden css={subformFixedRowCss}>
                    <div css={subformTableColCss} style={subformColumnWidthStyle(fixed.item.width)}>
                      <div css={isRemotePreview ? subformFixedPlaceholderCss : subformFixedHeaderCellCss}>
                        {label}
                      </div>
                    </div>

                    {columns.map(field => (
                      <div key={field.id} css={subformTableColCss} style={subformColumnWidthStyle(field.columnWidth)}>
                        <div css={subformColumnCellCss}>
                          <SampleCell field={field} />
                        </div>
                      </div>
                    ))}

                    <div css={subformAppendColCss} />
                  </div>
                ))
              : null}
        </div>
      </div>

      {fixed && fixedPreview
        ? (
            <span aria-hidden css={subformFixedFooterCss}>
              {formatCanvasFixedPreviewCaption(fixedPreview)}
            </span>
          )
        : (
            <span aria-hidden css={subformAddRowCss}>
              <EditorIcon name="plus" />
              {dynamicAddRowLabel(dynamic)}
            </span>
          )}
    </chrome.Subform>
  );
}

/**
 * One table column: the field's label as a header (with the live required mark)
 * over a disabled {@link SampleCell} editor (or header-only in grouped fixed
 * tables whose body rows render below group headers). Rendered inside a
 * {@link CanvasField} so the whole column selects, drags, duplicates, and
 * deletes like any block.
 */
function SubformColumn({ field, headerOnly = false }: { field: KeyedFormField; headerOnly?: boolean }): ReactElement {
  const required = isValidatableField(field) && field.validate?.required === true;

  return (
    <div css={subformColumnCss}>
      <div css={[subformColumnHeaderCss, headerOnly && subformColumnHeaderOnlyCss]}>
        <span css={subformColumnTitleCss}>{field.label ?? field.key}</span>
        {required ? <span aria-hidden="true" css={subformColumnRequiredCss}>*</span> : null}
      </div>

      {headerOnly
        ? null
        : (
            <div css={subformColumnCellCss}>
              <SampleCell field={field} />
            </div>
          )}
    </div>
  );
}

/**
 * Flex container preview. Lays its slots inline via the components `<Flex>`, each
 * slot a {@link CanvasField} flanked by beside {@link Zone}s. The container's
 * row-list is flattened to its blocks (each "row" is one slot); the inline body
 * wiring (fallback + slots + zones + drag suppression) is shared via
 * {@link useInlineBody}.
 */
function FlexPreview({ flex }: { flex: FlexNode }): ReactElement {
  const formGap = use(FormGapContext);
  const blocks = flex.children;
  const tailTarget = useMemo<DropZoneData>(() => {
    return { zone: "container", containerId: flex.id };
  }, [flex.id]);
  // A column-direction flex stacks its slots top-to-bottom, so its insertion
  // indicators must be horizontal bars on the block edges, not side bands.
  const body = useInlineBody(
    blocks,
    tailTarget,
    block => flexSlotStyle(block.flex),
    flex.direction === "column" ? "horizontal" : "vertical"
  );

  if (body.isEmpty) {
    return <EmptyZone disabled={body.suppressed} tailTarget={tailTarget} />;
  }

  return (
    <Flex
      ref={body.ref}
      align={FLEX_ALIGN_MAP[flex.align ?? "start"]}
      css={[flexPreviewCss, body.isDropTarget && flexAppendActiveCss]}
      gap={flex.gap ?? formGap}
      justify={FLEX_JUSTIFY_MAP[flex.justify ?? "start"]}
      vertical={flex.direction === "column"}
      wrap={flex.wrap ? "wrap" : "nowrap"}
    >
      {body.slots}
    </Flex>
  );
}

/**
 * Grid container preview. Lays its cells across a fixed number of equal columns
 * via real CSS grid, each cell a {@link CanvasField} flanked by beside
 * {@link Zone}s. The container's row-list is flattened to its blocks (each "row"
 * is one cell); the inline body wiring is shared via {@link useInlineBody}.
 */
function GridPreview({ grid }: { grid: GridNode }): ReactElement {
  const formGap = use(FormGapContext);
  const blocks = grid.children;
  const columns = gridColumnCount(grid);
  const tailTarget = useMemo<DropZoneData>(() => {
    return { zone: "container", containerId: grid.id };
  }, [grid.id]);
  const body = useInlineBody(blocks, tailTarget, block => gridCellStyle(block.span, columns));

  if (body.isEmpty) {
    return <EmptyZone disabled={body.suppressed} tailTarget={tailTarget} />;
  }

  return (
    <div
      ref={body.ref}
      css={[gridPreviewCss, body.isDropTarget && flexAppendActiveCss]}
      style={gridContainerStyle(grid, formGap)}
    >
      {body.slots}
    </div>
  );
}
