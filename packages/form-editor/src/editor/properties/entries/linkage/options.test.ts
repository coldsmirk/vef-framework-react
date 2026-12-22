import type { FormField } from "../../../../types";

import { LINKAGE_OPERATORS } from "../../../../engine/linkage";
import { operatorOptionsFor } from "./options";

const AMOUNT: FormField = {
  id: "F1",
  type: "number",
  key: "amount"
};

describe("operatorOptionsFor", () => {
  it("offers only the comparisons the source's control supports", () => {
    expect(operatorOptionsFor(AMOUNT, "eq").map(option => option.value)).not.toContain("contains");
  });

  it("keeps the comparison in use listed even when unsupported", () => {
    expect(operatorOptionsFor(AMOUNT, "contains")).toContainEqual({ value: "contains", label: "包含" });
  });

  it("offers everything where the source is not a known field", () => {
    expect(operatorOptionsFor(undefined, "eq")).toHaveLength(LINKAGE_OPERATORS.length);
  });
});
