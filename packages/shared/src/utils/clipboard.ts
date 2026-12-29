/**
 * Copy text to the clipboard. The asynchronous clipboard exists only in secure
 * contexts, and deployments are often served over plain HTTP inside a private
 * network, so the copy command stands in there: it is answered with the text
 * itself, which needs no selection and leaves the focus where it is.
 *
 * @param text - The text to copy
 * @throws When the browser refuses to copy
 */
export async function copyText(text: string): Promise<void> {
  if (globalThis.isSecureContext && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return;
  }

  function provideText(event: ClipboardEvent): void {
    event.preventDefault();
    event.stopImmediatePropagation();
    event.clipboardData?.setData("text/plain", text);
  }

  document.addEventListener("copy", provideText, { capture: true });

  try {
    if (!document.execCommand("copy")) {
      throw new Error("copy command refused");
    }
  } finally {
    document.removeEventListener("copy", provideText, true);
  }
}
