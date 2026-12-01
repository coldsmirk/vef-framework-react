import { css } from "@emotion/react";
import { globalCssVars } from "@vef-framework-react/components";

export const filterBarCss = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 8
});

export const filterInputCss = css({
  width: 220
});

export const filterGroupInputCss = css({
  width: 160
});

export const filterStatusSelectCss = css({
  width: 132
});

export const toolbarRowCss = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  width: "100%"
});

export const cellStackCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 2,
  minWidth: 0
});

export const tableNameCellCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 2,
  minWidth: 0,
  maxWidth: 230
});

export const cellPrimaryCss = css({
  fontWeight: 500,
  color: globalCssVars.colorText,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap"
});

export const cellSecondaryCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap"
});

export const endpointCellCss = css({
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  minWidth: 0,
  maxWidth: "100%"
});

export const tableEndpointCellCss = css({
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  minWidth: 0,
  maxWidth: 240
});

export const codeTextCss = css({
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorText,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap"
});

export const mutedCodeTextCss = css({
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextSecondary
});

export const statusCellCss = css({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: 2
});

export const statusHintCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary,
  lineHeight: 1.4
});

export const drawerContentCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 20
});

export const drawerFooterCss = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-end",
  gap: 8
});

export const sectionCardCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 12,
  padding: 14,
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadiusLg,
  background: globalCssVars.colorBgContainer
});

export const sectionHeaderCss = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8
});

export const sectionTitleCss = css({
  fontSize: globalCssVars.fontSize,
  fontWeight: 600,
  color: globalCssVars.colorText
});

export const sectionDescCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary,
  lineHeight: 1.5
});

export const formGridCss = css({
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 12
});

export const fieldBlockCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 4,
  minWidth: 0
});

export const fieldLabelCss = css({
  fontSize: globalCssVars.fontSizeSm,
  fontWeight: 500,
  color: globalCssVars.colorTextSecondary
});

export const requiredMarkCss = css({
  marginLeft: 3,
  color: globalCssVars.colorError
});

export const factsStripCss = css({
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadius,
  background: globalCssVars.colorFillQuaternary,
  overflow: "hidden"
});

export const factCellCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 2,
  padding: "8px 12px",
  minWidth: 0,

  "& + &": {
    borderLeft: `1px solid ${globalCssVars.colorBorderSecondary}`
  }
});

export const factNameCss = css({
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorTextTertiary
});

export const factValueCss = css({
  fontSize: globalCssVars.fontSizeSm,
  fontWeight: 500,
  color: globalCssVars.colorText,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap"
});

export const endpointBannerCss = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  padding: "10px 12px",
  borderRadius: globalCssVars.borderRadius,
  background: globalCssVars.colorFillQuaternary,
  border: `1px solid ${globalCssVars.colorBorderSecondary}`
});

export const fieldsPreviewGridCss = css({
  display: "flex",
  flexWrap: "wrap",
  gap: 6
});

export const fieldPreviewItemCss = css({
  display: "inline-flex",
  alignItems: "baseline",
  gap: 6,
  maxWidth: "100%",
  padding: "4px 8px",
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadius,
  background: globalCssVars.colorFillQuaternary,
  fontSize: globalCssVars.fontSizeSm
});

export const candidateListCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 6
});

export const candidateRowCss = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  width: "100%",
  padding: "8px 12px",
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadius,
  background: globalCssVars.colorBgContainer,
  textAlign: "left",
  cursor: "pointer",
  font: "inherit",
  transition: "background 0.15s ease, border-color 0.15s ease",

  "&:hover": {
    background: globalCssVars.colorFillQuaternary
  },

  "&:focus-visible": {
    outline: `2px solid ${globalCssVars.colorPrimary}`,
    outlineOffset: 1
  }
});

export const candidateRowSelectedCss = css({
  background: globalCssVars.colorPrimaryBg,
  borderColor: globalCssVars.colorPrimaryBorder,

  "&:hover": {
    background: globalCssVars.colorPrimaryBgHover
  }
});

export const candidateMetaCss = css({
  display: "flex",
  alignItems: "center",
  gap: 6,
  flexShrink: 0
});

export const candidatePaginationCss = css({
  display: "flex",
  justifyContent: "flex-end",
  paddingTop: 4
});

export const centeredEmptyCss = css({
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 140,
  padding: 20,
  textAlign: "center"
});

export const availableParamGridCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 6
});

export const availableParamRowCss = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  padding: "6px 10px",
  borderRadius: globalCssVars.borderRadius,
  background: globalCssVars.colorFillQuaternary
});

export const availableParamLeftCss = css({
  display: "flex",
  alignItems: "center",
  gap: 8,
  minWidth: 0
});

export const availableParamRightCss = css({
  display: "flex",
  alignItems: "center",
  gap: 6,
  flexShrink: 0
});

export const selectedParamCardCss = css({
  display: "flex",
  flexDirection: "column",
  gap: 10,
  padding: 12,
  border: `1px solid ${globalCssVars.colorBorderSecondary}`,
  borderRadius: globalCssVars.borderRadius,
  background: globalCssVars.colorFillQuaternary
});

export const selectedParamHeaderCss = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8
});

export const selectedParamTitleCss = css({
  display: "flex",
  alignItems: "center",
  gap: 6,
  minWidth: 0,
  flexWrap: "wrap"
});

export const selectedParamOrderCss = css({
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: globalCssVars.fontSizeSm,
  color: globalCssVars.colorPrimaryText,
  fontWeight: 600
});

export const openAddRowCss = css({
  display: "flex",
  alignItems: "center",
  gap: 8
});

export const mappingOptionRowCss = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  minWidth: 0
});

export const mappingOptionPathCss = css({
  fontFamily: globalCssVars.fontFamilyCode,
  fontSize: 11,
  color: globalCssVars.colorTextTertiary,
  flexShrink: 0
});
