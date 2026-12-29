import { afterEach, describe, expect, it, vi } from "vitest";

import { copyText } from "..";

/**
 * Raise the event a copy command raises, and return the text it is answered with.
 */
function raiseCopy(): string | undefined {
  let copied: string | undefined;
  const event = Object.assign(new Event("copy", { cancelable: true }), {
    clipboardData: {
      setData: (_type: string, text: string) => {
        copied = text;
      }
    }
  });

  document.dispatchEvent(event);

  return copied;
}

describe("utils/clipboard", () => {
  const writeText = vi.fn(() => Promise.resolve());

  function stubBrowser(isSecureContext: boolean, copy: () => boolean): void {
    vi.stubGlobal("isSecureContext", isSecureContext);
    vi.stubGlobal("navigator", { clipboard: isSecureContext ? { writeText } : undefined });
    document.execCommand = copy;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    writeText.mockClear();
  });

  it("uses the asynchronous clipboard in a secure context", async () => {
    stubBrowser(true, () => false);

    await copyText("secure");

    expect(writeText).toHaveBeenCalledWith("secure");
  });

  it("answers the copy command over plain HTTP, and only that one", async () => {
    let copied: string | undefined;
    stubBrowser(false, () => {
      copied = raiseCopy();
      return true;
    });

    await copyText("plain");

    expect(copied).toBe("plain");
    expect(raiseCopy()).toBeUndefined();
  });

  it("fails when the browser refuses to copy", async () => {
    stubBrowser(false, () => false);

    await expect(copyText("refused")).rejects.toThrow("copy command refused");
    expect(raiseCopy()).toBeUndefined();
  });
});
