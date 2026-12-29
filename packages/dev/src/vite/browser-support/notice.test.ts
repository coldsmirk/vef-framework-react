/// <reference lib="dom" />

import { afterEach, describe, expect, it, vi } from "vitest";

import { createBrowserNoticeScript } from "./notice";

function runIn(userAgent: string): HTMLElement | null {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  // eslint-disable-next-line no-new-func -- the script is text by nature; it runs before any module
  new Function(createBrowserNoticeScript(109))();

  return document.querySelector("#__vef-browser-notice");
}

describe("browser-support/createBrowserNoticeScript", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("tells an older browser to upgrade, and lets the user go on", () => {
    const notice = runIn("Mozilla/5.0 (Windows NT 6.1) AppleWebKit/537.36 Chrome/85.0.4183.121 Safari/537.36");

    expect(notice?.textContent).toContain("内核为 Chrome 85，本系统需要 Chrome 109 或更高版本");

    notice?.querySelector("button")?.click();

    expect(document.querySelector("#__vef-browser-notice")).toBeNull();
  });

  it("tells Internet Explorer", () => {
    expect(runIn("Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko")?.textContent).toContain("为 Internet Explorer");
  });

  it.each([
    "Mozilla/5.0 (Windows NT 6.1) AppleWebKit/537.36 Chrome/109.0.5414.120 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0"
  ])("leaves %s alone", userAgent => {
    expect(runIn(userAgent)).toBeNull();
  });
});
