import type { SearchableSelectProps } from "./searchable-select";

import userEvent from "@testing-library/user-event";

import { render, screen } from "../../test-utils";
import { SearchableSelect } from "./searchable-select";

// The codes never contain a label's words, so a search that matched the stored
// value would leave the list empty.
const CITIES = [
  { label: "北京", value: "101" },
  { label: "上海", value: "102" },
  { label: "南京", value: "103" },
  { label: "广州", value: "104" },
  { label: "深圳", value: "105" }
];

function visibleOptions(): Array<string | null> {
  return Array.from(document.querySelectorAll(".vef-select-item-option-content"), option => option.textContent);
}

async function search(query: string, props: SearchableSelectProps): Promise<void> {
  render(<SearchableSelect aria-label="城市" {...props} />);
  await userEvent.type(screen.getByRole("combobox", { name: "城市" }), query);
}

describe("SearchableSelect", () => {
  it.each([undefined, "multiple", "tags"] as const)("matches the labels of a long list (mode: %s)", async mode => {
    await search("京", { mode, options: CITIES });

    expect(visibleOptions()).toEqual(expect.arrayContaining(["北京", "南京"]));
    expect(visibleOptions()).not.toContain("上海");
  });

  it.each([undefined, "multiple"] as const)("leaves a list of four without a search (mode: %s)", async mode => {
    await search("京", { mode, options: CITIES.slice(0, 4) });

    expect(visibleOptions()).toEqual(["北京", "上海", "南京", "广州"]);
  });

  it("gains the search when the list grows", async () => {
    const { rerender } = render(<SearchableSelect aria-label="城市" options={CITIES.slice(0, 4)} />);
    rerender(<SearchableSelect aria-label="城市" options={CITIES} />);

    await userEvent.type(screen.getByRole("combobox", { name: "城市" }), "深");

    expect(visibleOptions()).toEqual(["深圳"]);
  });

  it("counts the options inside groups and searches them", async () => {
    await search("京", {
      options: [
        { label: "北方", options: CITIES.slice(0, 1) },
        { label: "南方", options: CITIES.slice(1) }
      ]
    });

    expect(visibleOptions()).toEqual(["北京", "南京"]);
  });

  it("does not count groups as options", async () => {
    await search("京", {
      options: [
        { label: "北方", options: CITIES.slice(0, 2) },
        { label: "南方", options: CITIES.slice(2, 4) }
      ]
    });

    expect(visibleOptions()).toEqual(["北京", "上海", "南京", "广州"]);
  });

  it("keeps an explicit search on a short list", async () => {
    await search("102", { options: CITIES.slice(0, 3), showSearch: { optionFilterProp: ["label", "value"] } });

    expect(visibleOptions()).toEqual(["上海"]);
  });

  it("keeps an explicit opt-out on a long list", async () => {
    await search("京", { options: CITIES, showSearch: false });

    expect(visibleOptions()).toHaveLength(CITIES.length);
  });

  it("still takes typed values in tags mode without options", async () => {
    const onChange = vi.fn();
    await search("自定义,", {
      mode: "tags",
      onChange,
      tokenSeparators: [","]
    });

    expect(onChange).toHaveBeenCalledWith(["自定义"], expect.anything());
  });
});
