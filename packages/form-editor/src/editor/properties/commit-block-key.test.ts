import type { BlockKeyOutcome, FormEditorStoreApi } from "../../store/form-store";

import { notify } from "../toolbar/notify";
import { commitBlockKey } from "./commit-block-key";

vi.mock("../toolbar/notify", () => {
  return { notify: vi.fn() };
});

function storeReturning(outcome: BlockKeyOutcome, device: "pc" | "mobile" = "mobile"): FormEditorStoreApi {
  const state = { device, setBlockKey: () => outcome };

  return { getState: () => state } as unknown as FormEditorStoreApi;
}

describe("commitBlockKey", () => {
  beforeEach(() => {
    vi.mocked(notify).mockClear();
  });

  it("says nothing about a plain rename", () => {
    commitBlockKey(storeReturning({ kind: "renamed", key: "phone" }), "m1", "phone");

    expect(notify).not.toHaveBeenCalled();
  });

  it("names the field the block now shares with the other device", () => {
    commitBlockKey(storeReturning({
      kind: "joined",
      key: "phone",
      counterpart: {
        id: "p1",
        type: "textfield",
        key: "phone",
        label: "电话"
      }
    }), "m1", "phone");

    expect(notify).toHaveBeenCalledWith("success", "已与 PC 端的「电话」合为同一个字段，校验、选项等数据规则沿用 PC 端的设置");
  });

  it("gives the key used instead of one already taken", () => {
    commitBlockKey(storeReturning({
      kind: "suffixed",
      key: "phone_2",
      requested: "phone",
      conflict: "taken"
    }), "m1", "phone");

    expect(notify).toHaveBeenCalledWith("warning", "「phone」已被占用，Key 已设为「phone_2」");
  });

  it("explains a key the other device binds to another kind of control", () => {
    commitBlockKey(storeReturning({
      kind: "suffixed",
      key: "amount_2",
      requested: "amount",
      conflict: "incompatible"
    }, "pc"), "f1", "amount");

    expect(notify).toHaveBeenCalledWith("warning", "「amount」在移动端是不同类型的控件，不能共用，Key 已设为「amount_2」");
  });
});
