import type {
  FieldDefinition,
  FieldLinkage,
  FormField,
  FormSchema,
  KeyedFormField,
  PresentationDevice,
  PresentationLayer,
  PropertyEntry
} from "../../types";
import type { DeviceRegistries, FormFieldRegistry } from "../registry/form-field-registry";
import type { ValidationIssue } from "../validation";
import type { ScopePath } from "./walk";

import { isDeepEqual, pick } from "@vef-framework-react/shared";

import { isKeyedField } from "../keys";
import { validateLinkageSchema } from "../linkage/validator";
import { hasOptionLevels, isTreeSelectField } from "../options";
import { isConfiguredValue } from "../property-value";
import { isInputDefinition } from "../registry/form-field-registry";
import { adoptNodeContract, areContractCompatibleLeafTypes, canShareBinding } from "./contract-sync";
import { updateNode } from "./mutate";
import { resolvePresentation, withPresentation } from "./presentation";
import { findField, findKeyedNodeByKeyInScope, findScope, isLeafField } from "./walk";

/**
 * Switching a field to another control.
 *
 * The field stays the same node bound to the same key, so its placement, its
 * linkage and everything that refers to it survive untouched. Its settings go
 * through the property entries of the two controls: a setting both declare
 * carries over, one the new control lacks is dropped, and one only the new
 * control has starts at that control's default. Controls therefore need no
 * pairwise rules, and one a host registers converts like a built-in.
 */

/**
 * What every leaf field carries whatever its control: identity, binding,
 * placement and linkage. No property entry declares these the same way for all
 * controls, so they move as they are.
 */
const CONTROL_INDEPENDENT_PROPERTIES = [
  "id",
  "key",
  "span",
  "flex",
  "columnWidth",
  "stack",
  "labelPosition",
  "linkage"
] as const satisfies ReadonlyArray<keyof KeyedFormField>;

export interface FieldTypeChange {
  /**
   * The schema being edited.
   */
  schema: FormSchema;
  /**
   * The device whose presentation holds the field.
   */
  device: PresentationDevice;
  fieldId: string;
  /**
   * The control to switch to.
   */
  type: string;
  registries: DeviceRegistries;
}

export interface FieldConversion {
  schema: FormSchema;
  /**
   * Labels of the configured settings the new control does not have.
   */
  droppedSettings: string[];
  /**
   * The options have several levels and the new control offers the first only.
   */
  hidesOptionLevels: boolean;
  /**
   * The other device's copy of the field changed its control too.
   */
  isTwinConverted: boolean;
}

function entriesOf(definition: FieldDefinition): PropertyEntry[] {
  return definition.properties.flatMap(group => group.entries).filter(entry => entry.readOnly !== true);
}

/**
 * Whether `entry` is the same setting as `source` and can hold `value`: a pick
 * from a list only carries over where the new list has it.
 */
function acceptsValue(entry: PropertyEntry | undefined, source: PropertyEntry, value: unknown): entry is PropertyEntry {
  return entry !== undefined
    && entry.type === source.type
    && (entry.options === undefined || entry.options.some(option => option.value === value));
}

/**
 * `field` as a `to` control. Only what the designer changed moves over: a
 * setting still at `from`'s default gives way to `to`'s own, so an unnamed
 * 文本框 becomes a 数字 rather than a number called 文本框.
 */
function convertControl(
  field: KeyedFormField,
  from: FieldDefinition,
  to: FieldDefinition
): { field: KeyedFormField; dropped: string[] } {
  const untouched = from.config.create() as FormField;
  const accepted = new Map(entriesOf(to).map(entry => [entry.id, entry]));
  const dropped: string[] = [];
  let next = { ...to.config.create(), ...pick(field, CONTROL_INDEPENDENT_PROPERTIES) } as FormField;

  for (const entry of entriesOf(from)) {
    const value = entry.read(field);

    if (isDeepEqual(value, entry.read(untouched))) {
      continue;
    }

    const target = accepted.get(entry.id);

    if (acceptsValue(target, entry, value)) {
      next = target.write(next, value);
    } else if (isConfiguredValue(value) && entry.visible?.(field) !== false) {
      dropped.push(entry.label);
    }
  }

  return { field: next as KeyedFormField, dropped };
}

interface ConversionSite {
  field: KeyedFormField;
  layer: PresentationLayer;
  from: FieldDefinition;
  /**
   * The other device's copy of the same field.
   */
  twin?: {
    device: PresentationDevice;
    field: KeyedFormField;
    from: FieldDefinition | undefined;
    layer: PresentationLayer;
    /**
     * Whether the two copies hold the same kind of value now. Copies already at
     * odds are not one field to keep in step.
     */
    isShared: boolean;
  };
}

function findTwin(
  schema: FormSchema,
  device: PresentationDevice,
  scope: ScopePath,
  field: KeyedFormField,
  registries: DeviceRegistries
): ConversionSite["twin"] {
  const otherDevice: PresentationDevice = device === "pc" ? "mobile" : "pc";
  const layer = resolvePresentation(schema, otherDevice);
  const twin = layer === undefined ? undefined : findKeyedNodeByKeyInScope(layer, scope, field.key);

  return layer === undefined || twin === undefined || !isLeafField(twin)
    ? undefined
    : {
        device: otherDevice,
        field: twin,
        from: registries[otherDevice].get(twin.type),
        layer,
        isShared: canShareBinding(field, twin)
      };
}

function locateField(args: Omit<FieldTypeChange, "type">): ConversionSite | undefined {
  const {
    device,
    fieldId,
    registries,
    schema
  } = args;
  const layer = resolvePresentation(schema, device);
  const field = layer === undefined ? undefined : findField(layer, fieldId);
  const from = field === undefined ? undefined : registries[device].get(field.type);

  if (layer === undefined || field === undefined || !isKeyedField(field) || !isInputDefinition(from)) {
    return undefined;
  }

  return {
    field,
    layer,
    from,
    twin: findTwin(schema, device, findScope(layer, fieldId) ?? [], field, registries)
  };
}

/**
 * The control `registry` stands in for `type` with: the same one, else one that
 * holds the same kind of value (a code editor on mobile is a text area).
 */
function counterpartOf(type: string, registry: FormFieldRegistry): FieldDefinition | undefined {
  const same = registry.get(type);

  return isInputDefinition(same)
    ? same
    : registry.list().find(definition => isInputDefinition(definition)
      && areContractCompatibleLeafTypes(definition.config.type, type));
}

/**
 * How the other device's copy follows a switch to `type`: it stays as it is
 * when its control holds the new kind of value or the two were not one field to
 * begin with, and changes to its device's counterpart otherwise. `undefined`
 * when it would have to change and cannot, which rules the switch out.
 */
function twinPlan(
  { twin }: ConversionSite,
  type: string,
  registries: DeviceRegistries
): { to?: FieldDefinition } | undefined {
  if (twin === undefined || !twin.isShared || areContractCompatibleLeafTypes(twin.field.type, type)) {
    return {};
  }

  const to = twin.from === undefined ? undefined : counterpartOf(type, registries[twin.device]);

  return to === undefined ? undefined : { to };
}

/**
 * The controls a field can switch to on its device, its current one included,
 * in palette order. Empty for a node that is not an input.
 */
export function collectConversionTargets(args: Omit<FieldTypeChange, "type">): FieldDefinition[] {
  const { device, registries } = args;
  const site = locateField(args);

  return site === undefined
    ? []
    : registries[device].list().filter(definition => isInputDefinition(definition)
      && twinPlan(site, definition.config.type, registries) !== undefined);
}

/**
 * Switch a field to another control, keeping both devices one field: a control
 * holding the same kind of value changes on this device alone (单选 → 下拉选择),
 * any other changes the other device's copy with it, since two copies holding
 * different kinds of value are what a deploy refuses.
 *
 * Linkage is left as written. What no longer fits the new control is the
 * validator's to point out, and the designer's to decide.
 *
 * Returns `undefined` when there is nothing to switch.
 */
export function convertFieldType(args: FieldTypeChange): FieldConversion | undefined {
  const {
    device,
    registries,
    schema,
    type
  } = args;
  const site = locateField(args);
  const to = registries[device].get(type);

  if (site === undefined || site.field.type === type || !isInputDefinition(to)) {
    return undefined;
  }

  const plan = twinPlan(site, type, registries);

  if (plan === undefined) {
    return undefined;
  }

  const {
    field,
    layer,
    twin
  } = site;
  const converted = convertControl(field, site.from, to);
  const dropped = new Set(converted.dropped);
  let next = withPresentation(schema, device, updateNode(layer, field.id, () => converted.field));

  if (twin !== undefined) {
    let copy = twin.field;

    if (plan.to !== undefined && twin.from !== undefined) {
      const twinConverted = convertControl(copy, twin.from, plan.to);

      copy = twinConverted.field;

      for (const label of twinConverted.dropped) {
        dropped.add(label);
      }
    }

    const aligned = canShareBinding(converted.field, copy) ? adoptNodeContract(converted.field, copy) : copy;

    if (aligned !== twin.field) {
      next = withPresentation(next, twin.device, updateNode(twin.layer, twin.field.id, () => aligned));
    }
  }

  return {
    schema: next,
    droppedSettings: [...dropped],
    hidesOptionLevels: isTreeSelectField(field)
      && "dataSource" in converted.field
      && !isTreeSelectField(converted.field)
      && hasOptionLevels(field.dataSource, schema.dataSources),
    isTwinConverted: plan.to !== undefined
  };
}

function linkageIssues(schema: FormSchema): Map<string, ValidationIssue> {
  const { mobile, pc } = schema.presentations;
  const issuesOf = (layer: PresentationLayer | undefined, linkage?: FieldLinkage): ValidationIssue[] => layer === undefined
    ? []
    : validateLinkageSchema(layer, linkage, schema.dataSources).issues;

  return new Map([
    ...issuesOf(pc, schema.linkage),
    ...issuesOf(mobile)
  ].map(issue => [`${issue.path}|${issue.code}`, issue]));
}

/**
 * The linkage problems `after` has and `before` did not — what a conversion
 * leaves for the designer to adjust. Read off the validator itself, so a
 * confirmation names exactly what the editor will point out afterwards.
 */
export function collectNewLinkageIssues(before: FormSchema, after: FormSchema): ValidationIssue[] {
  const known = linkageIssues(before);

  return linkageIssues(after)
    .entries()
    .filter(([id]) => !known.has(id))
    .map(([, issue]) => issue)
    .toArray();
}
