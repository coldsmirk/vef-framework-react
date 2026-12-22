import type { FormEditorStoreApi } from "../../store/form-store";

import { nodeLabel } from "../../engine/schema/walk";
import { notify } from "../toolbar/notify";

/**
 * Commit a typed data-binding key and tell the designer whenever the result is
 * more than the plain rename they asked for: the block now shares a field with
 * the other device, or it carries another key than the one typed.
 */
export function commitBlockKey(storeApi: FormEditorStoreApi, nodeId: string, key: string): void {
  const outcome = storeApi.getState().setBlockKey({ nodeId, key });
  // Always follows a Chinese character below, so the Latin name brings its space.
  const otherDevice = storeApi.getState().device === "pc" ? "移动端" : " PC 端";

  if (outcome.kind === "joined") {
    const name = nodeLabel(outcome.counterpart) ?? outcome.key;

    notify("success", `已与${otherDevice}的「${name}」合为同一个字段，校验、选项等数据规则沿用${otherDevice}的设置`);
  } else if (outcome.kind === "suffixed") {
    const reason = outcome.conflict === "taken"
      ? "已被占用"
      : `在${otherDevice}是不同类型的控件，不能共用`;

    notify("warning", `「${outcome.requested}」${reason}，Key 已设为「${outcome.key}」`);
  }
}
