/**
 * Whether a property value counts as set: anything but an absent value, an
 * empty text, list or object, and an unticked box.
 */
export function isConfiguredValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return false;
  }

  if (typeof value === "string") {
    return value.length > 0;
  }

  if (typeof value === "number") {
    return Number.isFinite(value);
  }

  if (Array.isArray(value)) {
    return value.length > 0;
  }

  return typeof value === "object" ? Object.keys(value).length > 0 : Boolean(value);
}
