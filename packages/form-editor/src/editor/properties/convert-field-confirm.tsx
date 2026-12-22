import type { DeviceRegistries } from "../../engine/registry/form-field-registry";
import type { FormEditorStoreApi } from "../../store/form-store";

import { collectNewLinkageIssues, convertFieldType } from "../../engine/schema/convert-field";
import { DialogLines, UNDOABLE_FOOTNOTE } from "../dialog-lines";
import { describeIssueLocation } from "../issue-location";
import { confirmDialog, notify } from "../toolbar/notify";

/**
 * Places named in one line before the rest is only counted.
 */
const MAX_NAMED_PLACES = 3;

/**
 * Switch a field to another control. A switch that keeps everything commits at
 * once; one that loses settings or leaves linkage to adjust says what first.
 * The preview runs the very conversion the store commits, so it cannot promise
 * anything else.
 */
export function convertFieldWithConfirm(
  storeApi: FormEditorStoreApi,
  registries: DeviceRegistries,
  fieldId: string,
  type: string
): void {
  const { device, schema } = storeApi.getState();
  const change = {
    schema,
    device,
    fieldId,
    type,
    registries
  };
  const conversion = convertFieldType(change);

  if (conversion === undefined) {
    return;
  }

  const otherDevice = device === "pc" ? "移动端" : "PC 端";
  const name = registries[device].get(type)?.config.name ?? type;
  const places = new Set(
    collectNewLinkageIssues(schema, conversion.schema)
      .map(issue => describeIssueLocation(issue.path, conversion.schema, device, registries) ?? issue.path)
  );
  const lines: string[] = [];

  if (conversion.droppedSettings.length > 0) {
    lines.push(`「${name}」没有这些设置，将被清除：${conversion.droppedSettings.join("、")}`);
  }

  if (conversion.hidesOptionLevels) {
    lines.push("只能选择第一级选项，下级选项不再显示");
  }

  if (places.size > 0) {
    const named = [...places].slice(0, MAX_NAMED_PLACES).join("；");

    lines.push(`${places.size} 处联动不适用于「${name}」，更换后需要手动调整：${named}${places.size > MAX_NAMED_PLACES ? " 等" : ""}`);
  }

  const commit = (): void => {
    storeApi.getState().setFieldType({
      fieldId,
      type,
      registries
    });

    if (conversion.isTwinConverted) {
      notify("success", `已更换为「${name}」，${otherDevice}的同一个字段也一起更换`);
    }
  };

  if (lines.length === 0) {
    commit();
    return;
  }

  if (conversion.isTwinConverted) {
    lines.push(`${otherDevice}的同一个字段会一起更换`);
  }

  confirmDialog(`更换为「${name}」？`, <DialogLines footnote={UNDOABLE_FOOTNOTE} lines={lines} />, {
    okText: "更换",
    okIcon: "arrow-left-right",
    okType: "primary",
    onOk: commit,
    detail: [...lines, UNDOABLE_FOOTNOTE].join("\n")
  });
}
