import type { JSX } from "react";

import type { BaseLayoutProps } from "./props";

import * as styles from "./styles";
import { useBaseLayout } from "./use-base-layout";

export function BaseLayout(props: BaseLayoutProps): JSX.Element {
  const {
    isHeaderVisible,
    isBannerVisible,
    isTabsVisible,
    isSidebarVisible,
    isFooterVisible,
    cssVars
  } = useBaseLayout(props);

  const {
    header,
    headerClassName,
    banner,
    tabs,
    tabsClassName,
    sidebar,
    sidebarClassName,
    isSidebarBelowHeader = false,
    footer,
    footerClassName,
    className,
    children
  } = props;

  const headerStyles = isSidebarVisible && !isSidebarBelowHeader
    ? [styles.header, styles.sidebarGap]
    : [styles.header];

  const sidebarStyles = isSidebarBelowHeader
    ? [styles.sidebar, styles.sidebarBelowHeader]
    : [styles.sidebar];

  // The banner sits below the header in every menu layout, so it clears the
  // sidebar whenever one is shown, as the tabs do.
  const bannerStyles = isSidebarVisible
    ? [styles.banner, styles.sidebarGap]
    : [styles.banner];

  const tabsStyles = isSidebarVisible
    ? [styles.tabs, styles.sidebarGap]
    : [styles.tabs];

  const mainStyles = isSidebarVisible
    ? [styles.main, styles.sidebarGap]
    : styles.main;

  const footerStyles = isSidebarVisible
    ? [styles.footer, styles.sidebarGap]
    : [styles.footer];

  return (
    <div css={styles.layout} style={cssVars}>
      {isHeaderVisible && (
        <header className={headerClassName} css={headerStyles}>
          {header}
        </header>
      )}

      {isBannerVisible && (
        <section css={bannerStyles}>
          {banner}
        </section>
      )}

      {isTabsVisible && (
        <section className={tabsClassName} css={tabsStyles}>
          {tabs}
        </section>
      )}

      {isSidebarVisible && (
        <aside className={sidebarClassName} css={sidebarStyles}>
          {sidebar}
        </aside>
      )}

      <main className={className} css={mainStyles}>
        {children}
      </main>

      {isFooterVisible && (
        <footer className={footerClassName} css={footerStyles}>
          {footer}
        </footer>
      )}
    </div>
  );
}

export { type BaseLayoutProps } from "./props";
