/**
 * Mirrors the backend's storage table name rule (`storage.ValidateTableName`):
 * lowercase words joined by single underscores, starting with a letter.
 */
const FORM_TABLE_NAME_PATTERN = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

/**
 * The longest storage table name, so every detail table's name still fits
 * the database's identifier limit.
 */
export const FORM_TABLE_NAME_MAX_LENGTH = 24;

/**
 * What every storage table's physical name starts with.
 */
export const FORM_TABLE_PREFIX = "apv_form_";

/**
 * Derives a storage table name from a flow code: lower-cased, every run of
 * other characters an underscore, a leading digit dropped, cut to the length
 * limit. Empty when the code holds no usable character.
 */
export function suggestFormTableName(code: string): string {
  return code
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replace(/^[\d_]+/, "")
    .slice(0, FORM_TABLE_NAME_MAX_LENGTH)
    .replace(/_+$/, "");
}

/**
 * Why a storage table name cannot be saved; undefined when it can.
 */
export function formTableNameIssue(name: string): string | undefined {
  if (name === "") {
    return "请填写存储表名";
  }

  if (name.length > FORM_TABLE_NAME_MAX_LENGTH) {
    return `存储表名不能超过 ${FORM_TABLE_NAME_MAX_LENGTH} 个字符`;
  }

  if (!FORM_TABLE_NAME_PATTERN.test(name)) {
    return "存储表名只能使用小写字母、数字和单个下划线，并以字母开头、不以下划线结尾";
  }

  return undefined;
}
