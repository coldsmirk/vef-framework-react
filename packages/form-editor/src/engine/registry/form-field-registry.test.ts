import { createDefaultRegistry } from "./defaults";
import { isInputDefinition } from "./form-field-registry";

describe("isInputDefinition", () => {
  const registry = createDefaultRegistry();

  it("accepts a keyed leaf field type", () => {
    expect(isInputDefinition(registry.get("textfield"))).toBe(true);
  });

  it("rejects a non-keyed leaf type", () => {
    expect(isInputDefinition(registry.get("button"))).toBe(false);
  });

  it("rejects a container type", () => {
    expect(isInputDefinition(registry.get("subform"))).toBe(false);
  });

  it("rejects an unknown type", () => {
    expect(isInputDefinition(registry.get("nope"))).toBe(false);
  });
});
