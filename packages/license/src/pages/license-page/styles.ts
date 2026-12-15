import { css, keyframes } from "@emotion/react";
import { globalCssVars } from "@vef-framework-react/components";

const rise = keyframes({
  from: {
    opacity: 0,
    transform: "translateY(6px)"
  }
});

const surface = {
  background: globalCssVars.colorBgContainer,
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadiusLg,
  boxShadow: globalCssVars.boxShadowTertiary
} as const;

const narrow = "@media (max-width: 640px)";

/**
 * The ink state colors are taken towards to read as text (see `inkOf`).
 */
const inkScope = {
  "html.dark &": {
    "--vef-license-ink": "#fff"
  }
} as const;

/**
 * Keeps unwrapping content (the deployment code, the product name) from
 * widening the scroll area's table-layout wrapper past the viewport: the page
 * takes the wrapper's width instead of contributing its own.
 */
export const scrollFitCss = css({
  width: 0,
  minWidth: "100%"
});

export const pageCss = css(inkScope, {
  display: "flex",
  flexDirection: "column",
  gap: 20,
  width: "100%",
  maxWidth: 1160,
  marginInline: "auto",
  padding: "20px 24px 24px",
  [narrow]: {
    padding: 16
  }
});

export const headerCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "flex-end",
  justifyContent: "space-between",
  gap: "12px 24px"
});

export const titleCss = css({
  margin: 0,
  fontSize: 20,
  fontWeight: 600,
  lineHeight: 1.3,
  color: globalCssVars.colorText
});

export const subtitleCss = css({
  margin: "4px 0 0",
  fontSize: globalCssVars.fontSize,
  color: globalCssVars.colorTextTertiary
});

export const headerActionsCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 8,
  minWidth: 0,
  maxWidth: "100%"
});

export const codeChipCss = css({
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  height: globalCssVars.controlHeight,
  minWidth: 0,
  maxWidth: "100%",
  paddingInline: "12px 2px",
  border: `1px solid ${globalCssVars.colorBorder}`,
  borderRadius: globalCssVars.borderRadius,
  background: globalCssVars.colorBgContainer
});

export const codeChipLabelCss = css({
  flexShrink: 0,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

export const codeChipValueCss = css({
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorText
});

export const cardCss = css(surface, {
  overflow: "hidden"
});

export const heroTopCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "flex-start",
  gap: "20px 32px",
  padding: 24
});

export const heroMainCss = css({
  display: "flex",
  flex: "1 1 300px",
  alignItems: "flex-start",
  gap: 16,
  minWidth: 0
});

export const heroIconCss = css({
  display: "grid",
  flexShrink: 0,
  placeItems: "center",
  width: 48,
  height: 48,
  borderRadius: "50%"
});

export const heroTextCss = css({
  flex: 1,
  minWidth: 0
});

export const heroMetaIconCss = css({
  color: globalCssVars.colorTextTertiary
});

export const heroTitleCss = css({
  margin: 0,
  fontSize: 20,
  fontWeight: 600,
  lineHeight: 1.25,
  color: globalCssVars.colorText
});

export const heroMetaCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "4px 8px",
  marginTop: 6,
  fontSize: globalCssVars.fontSize,
  color: globalCssVars.colorTextSecondary
});

export const heroLicenseeCss = css({
  fontWeight: 500,
  color: globalCssVars.colorText
});

export const heroProductCss = css({
  whiteSpace: "nowrap",
  "&::before": {
    content: "\"·\"",
    marginInlineEnd: 8,
    color: globalCssVars.colorTextQuaternary,
    [narrow]: {
      content: "none"
    }
  }
});

export const heroNoteCss = css({
  maxWidth: "72ch",
  margin: "12px 0 0",
  fontSize: globalCssVars.fontSize,
  lineHeight: 1.6
});

export const heroReasonCss = css({
  margin: "6px 0 0",
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary,
  overflowWrap: "anywhere"
});

export const metricCss = css({
  flexShrink: 0,
  textAlign: "right",
  [narrow]: {
    paddingInlineStart: 64,
    textAlign: "left"
  }
});

export const metricLabelCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

export const metricValueCss = css({
  display: "flex",
  alignItems: "baseline",
  justifyContent: "flex-end",
  gap: 4,
  marginTop: 4,
  [narrow]: {
    justifyContent: "flex-start"
  }
});

export const metricNumberCss = css({
  fontSize: 32,
  fontWeight: 600,
  lineHeight: 1,
  fontVariantNumeric: "tabular-nums",
  color: globalCssVars.colorText
});

export const metricUnitCss = css({
  fontSize: globalCssVars.fontSize,
  color: globalCssVars.colorTextSecondary
});

export const termCss = css({
  padding: "0 24px 20px"
});

export const termTrackCss = css({
  position: "relative",
  height: 6,
  overflow: "hidden",
  borderRadius: 999,
  background: globalCssVars.colorFillSecondary
});

export const termFillCss = css({
  position: "absolute",
  insetBlock: 0,
  insetInlineStart: 0,
  borderRadius: 999
});

export const termLabelsCss = css({
  display: "flex",
  justifyContent: "space-between",
  marginTop: 8,
  fontSize: globalCssVars.fontSizeSm,
  fontVariantNumeric: "tabular-nums",
  color: globalCssVars.colorTextTertiary
});

/**
 * Joined cells, each drawing its right and bottom hairline: the card clips the
 * outer ones, so any number of cells on any number of rows divides evenly.
 */
export const factsCss = css({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
  margin: 0,
  borderTop: `1px solid ${globalCssVars.colorBorderSecondary}`
});

export const factCss = css({
  minWidth: 0,
  padding: "16px 20px",
  boxShadow: `1px 0 0 0 ${globalCssVars.colorBorderSecondary}, 0 1px 0 0 ${globalCssVars.colorBorderSecondary}`,
  [narrow]: {
    paddingInline: 16
  }
});

export const factLabelCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

export const factValueCss = css({
  margin: "4px 0 0",
  fontSize: globalCssVars.fontSize,
  fontWeight: 500,
  fontVariantNumeric: "tabular-nums",
  color: globalCssVars.colorText,
  overflowWrap: "anywhere"
});

export const factCodeCss = css({
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: 13,
  fontWeight: 400
});

export const restartNoticeCss = css({
  borderRadius: globalCssVars.borderRadiusLg
});

export const sectionHeaderCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "baseline",
  justifyContent: "space-between",
  gap: "4px 16px",
  marginBottom: 12
});

export const sectionTitleCss = css({
  margin: 0,
  fontSize: 16,
  fontWeight: 600,
  color: globalCssVars.colorText
});

export const sectionCountCss = css({
  marginInlineStart: 8,
  fontSize: globalCssVars.fontSize,
  fontWeight: 400,
  fontVariantNumeric: "tabular-nums",
  color: globalCssVars.colorTextTertiary
});

export const sectionNoteCss = css({
  margin: 0,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

export const tilesCss = css({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
  gap: 12,
  margin: 0,
  padding: 0,
  listStyle: "none"
});

export const tileCss = css(surface, {
  display: "flex",
  alignItems: "center",
  gap: 12,
  minWidth: 0,
  padding: 16
});

export const monogramCss = css({
  display: "grid",
  flexShrink: 0,
  placeItems: "center",
  width: 40,
  height: 40,
  borderRadius: globalCssVars.borderRadius,
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: "0.04em",
  background: globalCssVars.colorPrimaryBg,
  color: globalCssVars.colorPrimaryText
});

export const monogramIdleCss = css({
  background: globalCssVars.colorFillTertiary,
  color: globalCssVars.colorTextTertiary
});

export const tileTextCss = css({
  minWidth: 0
});

export const tileNameCss = css({
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  fontSize: globalCssVars.fontSize,
  fontWeight: 500,
  color: globalCssVars.colorText
});

export const tileNameIdleCss = css({
  color: globalCssVars.colorTextTertiary
});

export const tileMetaCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 6,
  marginTop: 4,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

export const dotCss = css({
  width: 6,
  height: 6,
  flexShrink: 0,
  borderRadius: "50%"
});

export const renewCss = css(surface, {
  padding: 24
});

export const renewHeaderCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: 16,
  marginBottom: 20
});

export const renewTextCss = css({
  flex: "1 1 240px",
  minWidth: 0
});

export const bodyTextCss = css({
  margin: "4px 0 0",
  fontSize: globalCssVars.fontSize,
  lineHeight: 1.6,
  color: globalCssVars.colorTextSecondary
});

export const fillCss = css({
  height: "100%",
  overflowY: "auto"
});

export const emptyCss = css(inkScope, {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: "100%",
  padding: "40px 16px"
});

export const emptyInnerCss = css({
  width: "100%",
  maxWidth: 560,
  animation: `${rise} 260ms ${globalCssVars.motionEaseOut}`,
  "@media (prefers-reduced-motion: reduce)": {
    animation: "none"
  }
});

export const emptyHeadCss = css({
  textAlign: "center"
});

export const emptyIconCss = css({
  display: "grid",
  placeItems: "center",
  width: 56,
  height: 56,
  marginInline: "auto",
  borderRadius: 16,
  background: globalCssVars.colorPrimaryBg,
  color: globalCssVars.colorPrimaryText
});

export const emptyIconDangerCss = css({
  background: globalCssVars.colorErrorBg,
  color: globalCssVars.colorErrorText
});

export const emptyTitleCss = css({
  margin: "20px 0 0",
  fontSize: 24,
  fontWeight: 600,
  lineHeight: 1.3,
  color: globalCssVars.colorText
});

export const emptyTextCss = css({
  maxWidth: "48ch",
  margin: "8px auto 0",
  fontSize: globalCssVars.fontSize,
  lineHeight: 1.6,
  textWrap: "balance",
  color: globalCssVars.colorTextSecondary
});

export const stepsCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  margin: "24px 0 0",
  padding: 0,
  listStyle: "none",
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextSecondary
});

export const stepCss = css({
  display: "flex",
  alignItems: "center",
  gap: 8
});

export const stepNumberCss = css({
  display: "grid",
  placeItems: "center",
  width: 20,
  height: 20,
  borderRadius: "50%",
  fontSize: 11,
  fontWeight: 600,
  fontVariantNumeric: "tabular-nums",
  background: globalCssVars.colorPrimaryBg,
  color: globalCssVars.colorPrimaryText
});

export const stepArrowCss = css({
  color: globalCssVars.colorTextQuaternary
});

export const emptyCardCss = css(surface, {
  marginTop: 24,
  overflow: "hidden"
});

export const codeRowCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 12,
  padding: "16px 20px"
});

export const codeBlockCss = css({
  flex: "1 1 300px",
  minWidth: 0
});

export const codeBlockValueCss = css({
  display: "block",
  marginTop: 4,
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: 15,
  color: globalCssVars.colorText,
  [narrow]: {
    fontSize: 13
  }
});

export const emptyImportCss = css({
  padding: "16px 20px 20px",
  borderTop: `1px solid ${globalCssVars.colorBorderSecondary}`
});

export const importPanelCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 12
});

export const dropzoneCss = css({
  position: "relative",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 8,
  padding: "28px 24px",
  textAlign: "center",
  cursor: "pointer",
  border: `1px dashed color-mix(in srgb, ${globalCssVars.colorText} 20%, transparent)`,
  borderRadius: globalCssVars.borderRadiusLg,
  background: globalCssVars.colorFillQuaternary,
  transition: `border-color ${globalCssVars.motionDurationMid}, background-color ${globalCssVars.motionDurationMid}`,
  "&:hover": {
    borderColor: globalCssVars.colorPrimary
  },
  "&:focus-within": {
    borderColor: globalCssVars.colorPrimary,
    outline: `2px solid ${globalCssVars.colorPrimaryBorder}`,
    outlineOffset: 1
  }
});

export const dropzoneActiveCss = css({
  borderColor: globalCssVars.colorPrimary,
  background: globalCssVars.colorPrimaryBg
});

export const dropIconCss = css({
  display: "grid",
  placeItems: "center",
  width: 40,
  height: 40,
  borderRadius: "50%",
  background: globalCssVars.colorBgContainer,
  boxShadow: globalCssVars.boxShadowTertiary,
  color: globalCssVars.colorPrimaryText
});

export const dropTextCss = css({
  fontSize: globalCssVars.fontSize,
  color: globalCssVars.colorText
});

export const dropLinkCss = css({
  color: globalCssVars.colorPrimaryText
});

export const dropHintCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

export const visuallyHiddenCss = css({
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap"
});

export const fileRowCss = css({
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "12px 16px",
  border: `1px solid ${globalCssVars.colorBorder}`,
  borderRadius: globalCssVars.borderRadiusLg,
  background: globalCssVars.colorFillQuaternary
});

export const fileIconCss = css({
  display: "grid",
  flexShrink: 0,
  placeItems: "center",
  width: 36,
  height: 36,
  borderRadius: globalCssVars.borderRadius,
  background: globalCssVars.colorPrimaryBg,
  color: globalCssVars.colorPrimaryText
});

export const fileTextCss = css({
  flex: 1,
  minWidth: 0
});

export const fileNameCss = css({
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  fontSize: globalCssVars.fontSize,
  fontWeight: 500,
  color: globalCssVars.colorText
});

export const fileMetaCss = css({
  marginTop: 2,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

export const pasteCss = css({
  height: 154,
  resize: "none",
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: globalCssVars.fontSizeSm,
  lineHeight: 1.6
});

export const importActionsCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12
});

export const importButtonsCss = css({
  display: "flex",
  alignItems: "center",
  gap: 8,
  marginInlineStart: "auto"
});

export const importHintCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

export const dialogIntroCss = css({
  margin: "0 0 16px",
  fontSize: globalCssVars.fontSize,
  lineHeight: 1.6,
  color: globalCssVars.colorTextSecondary
});

export const dialogCodeCss = css({
  display: "flex",
  marginBottom: 16,
  background: globalCssVars.colorFillQuaternary
});
