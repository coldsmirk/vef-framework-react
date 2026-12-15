/**
 * The words a boolean field shows for its state when the designer gave it no
 * caption of its own: 是 for true, 否 for false.
 */
export function booleanCaption(caption: string | undefined, checked: boolean): string {
  return caption ?? (checked ? "是" : "否");
}
