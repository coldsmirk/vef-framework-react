/**
 * Diagnostic code raised by the schema→approval projection. Error-severity
 * codes are contract-breaking (the Go deploy or runtime validation would
 * reject the result); warning-severity codes flag fidelity loss the host
 * should surface but may accept.
 */
export type ProjectionIssueCode
  = | "unknown_field_type_unprojectable"
    | "nested_subform_unsupported"
    | "table_columns_empty"
    | "table_rows_mode_invalid"
    | "table_fixed_rows_item_key_empty"
    | "table_fixed_rows_item_key_conflict"
    | "table_fixed_rows_source_kind_invalid"
    | "table_fixed_rows_source_invalid"
    | "table_fixed_rows_group_key_empty"
    | "table_fixed_rows_group_key_conflict"
    | "table_fixed_rows_groups_empty"
    | "table_fixed_rows_group_value_empty"
    | "table_fixed_rows_group_value_duplicate"
    | "table_fixed_rows_group_label_empty"
    | "table_fixed_rows_group_source_invalid"
    | "pattern_unsupported"
    | "decimal_scale_missing"
    | "linkage_not_projected"
    | "cross_device_key_mismatch"
    | "cross_device_kind_mismatch"
    | "cross_device_options_mismatch"
    | "cross_device_validation_mismatch"
    | "cross_device_storage_mismatch"
    | "cross_device_table_mismatch"
    | "cross_device_table_rows_mismatch";

/**
 * One projection diagnostic. Structurally aligned with form-editor's
 * `ValidationIssue` (`path` / `code` / `severity` / `message`) so hosts can
 * render both kinds through one list, but the code namespace is the bridge's
 * own — form-editor's `ValidationIssueCode` is a closed union.
 *
 * `path` is the field-key chain: `"amount"` for a top-level field,
 * `"items.price"` for a detail-table column.
 */
export interface ProjectionIssue {
  path: string;
  code: ProjectionIssueCode;
  severity: "error" | "warning";
  message: string;
}

export function issueUnknownFieldType(path: string, type: string): ProjectionIssue {
  return {
    path,
    code: "unknown_field_type_unprojectable",
    severity: "error",
    message: `字段 "${path}" 的控件类型 "${type}" 未注册,无法投影(审批表单数据是封闭契约,未投影的字段会导致提交被拒)`
  };
}

export function issueNestedSubform(path: string): ProjectionIssue {
  return {
    path,
    code: "nested_subform_unsupported",
    severity: "error",
    message: `明细表模板中嵌套了子表 "${path}",审批明细表仅支持单级`
  };
}

export function issueTableColumnsEmpty(path: string): ProjectionIssue {
  return {
    path,
    code: "table_columns_empty",
    severity: "error",
    message: `明细表 "${path}" 没有可投影的列`
  };
}

export function issueTableRowsModeInvalid(path: string, mode: string): ProjectionIssue {
  return {
    path,
    code: "table_rows_mode_invalid",
    severity: "error",
    message: `明细表 "${path}" 的行模式 "${mode}" 无效(仅支持 dynamic 或 fixed)`
  };
}

export function issueTableFixedRowsItemKeyEmpty(path: string): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_item_key_empty",
    severity: "error",
    message: `固定行明细表 "${path}" 缺少项目字段键`
  };
}

export function issueTableFixedRowsItemKeyConflict(path: string, itemKey: string): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_item_key_conflict",
    severity: "error",
    message: `固定行明细表 "${path}" 的项目字段键 "${itemKey}" 与模板列键冲突`
  };
}

export function issueTableFixedRowsSourceKindInvalid(path: string, kind: string): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_source_kind_invalid",
    severity: "error",
    message: `固定行明细表 "${path}" 的行来源类型 "${kind}" 无效(仅支持单一数据源或分组)`
  };
}

export function issueTableFixedRowsSourceInvalid(path: string): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_source_invalid",
    severity: "error",
    message: `固定行明细表 "${path}" 的行项目来源无效(静态来源须非空且值唯一,或配置有效的字典/接口来源)`
  };
}

export function issueTableFixedRowsGroupKeyEmpty(path: string): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_group_key_empty",
    severity: "error",
    message: `固定行明细表 "${path}" 缺少分组字段键`
  };
}

export function issueTableFixedRowsGroupKeyConflict(path: string, groupKey: string): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_group_key_conflict",
    severity: "error",
    message: `固定行明细表 "${path}" 的分组字段键 "${groupKey}" 与项目字段键或模板列键冲突`
  };
}

export function issueTableFixedRowsGroupsEmpty(path: string): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_groups_empty",
    severity: "error",
    message: `固定行明细表 "${path}" 至少需要配置一个分组`
  };
}

export function issueTableFixedRowsGroupValueEmpty(path: string, index: number): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_group_value_empty",
    severity: "error",
    message: `固定行明细表 "${path}" 第 ${index} 个分组缺少编码`
  };
}

export function issueTableFixedRowsGroupValueDuplicate(path: string, value: string): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_group_value_duplicate",
    severity: "error",
    message: `固定行明细表 "${path}" 存在重复的分组编码 "${value}"`
  };
}

export function issueTableFixedRowsGroupLabelEmpty(path: string, index: number): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_group_label_empty",
    severity: "error",
    message: `固定行明细表 "${path}" 第 ${index} 个分组缺少名称`
  };
}

export function issueTableFixedRowsGroupSourceInvalid(path: string, groupValue: string): ProjectionIssue {
  return {
    path,
    code: "table_fixed_rows_group_source_invalid",
    severity: "error",
    message: `固定行明细表 "${path}" 的分组 "${groupValue}" 行项目来源无效(静态来源须非空且值唯一,或配置有效的字典/接口来源)`
  };
}

export function issuePatternUnsupported(path: string): ProjectionIssue {
  return {
    path,
    code: "pattern_unsupported",
    severity: "error",
    message: `字段 "${path}" 的正则包含服务端(RE2)不支持的构造(lookahead / lookbehind / 反向引用),部署将被拒绝`
  };
}

export function issueDecimalScaleMissing(path: string): ProjectionIssue {
  return {
    path,
    code: "decimal_scale_missing",
    severity: "warning",
    message: `字段 "${path}" 的列类型为 decimal 但未配置小数位数(precision),独立表存储将按 0 位小数舍入`
  };
}

export function issueLinkageNotProjected(path: string): ProjectionIssue {
  return {
    path,
    code: "linkage_not_projected",
    severity: "warning",
    message: `字段 "${path}" 配置了联动规则,审批服务端不理解联动(被联动隐藏的字段不提交值,可能与必填校验冲突)`
  };
}

/**
 * Two same-named fields of one kind, each on its own device under its own key:
 * almost always one field whose keys drifted apart. A warning, since a form may
 * mean them as two.
 */
export function issueCrossDeviceKeyMismatch(mobileKey: string, pcKey: string, label: string): ProjectionIssue {
  return {
    path: mobileKey,
    code: "cross_device_key_mismatch",
    severity: "warning",
    message: `移动端的「${label}」("${mobileKey}")与 PC 端的同名字段("${pcKey}") Key 不同,会作为两个字段分别保存;若是同一个字段,请将两端的字段 Key 改成相同`
  };
}

export function issueCrossDeviceKindMismatch(path: string, pcKind: string, mobileKind: string): ProjectionIssue {
  return {
    path,
    code: "cross_device_kind_mismatch",
    severity: "error",
    message: `字段 "${path}" 在 PC 与移动端映射到不同的类型("${pcKind}" / "${mobileKind}"),投影以 PC 为准——另一端提交的值形状不符,提交将被服务端拒绝`
  };
}

export function issueCrossDeviceOptionsMismatch(path: string): ProjectionIssue {
  return {
    path,
    code: "cross_device_options_mismatch",
    severity: "error",
    message: `字段 "${path}" 在 PC 与移动端的选项来源不一致,投影以 PC 为准——另一端提交的选项值或标签不符,提交将被服务端拒绝`
  };
}

export function issueCrossDeviceValidationMismatch(path: string): ProjectionIssue {
  return {
    path,
    code: "cross_device_validation_mismatch",
    severity: "error",
    message: `字段 "${path}" 在 PC 与移动端的校验规则不一致,投影以 PC 为准——两端必须执行相同的提交约束`
  };
}

export function issueCrossDeviceStorageMismatch(path: string, pcStorage: string, mobileStorage: string): ProjectionIssue {
  return {
    path,
    code: "cross_device_storage_mismatch",
    severity: "error",
    message: `字段 "${path}" 在 PC 与移动端的存储列类型或精度不一致("${pcStorage}" / "${mobileStorage}"),两端必须使用相同的数据存储契约`
  };
}

export function issueCrossDeviceTableMismatch(path: string): ProjectionIssue {
  return {
    path,
    code: "cross_device_table_mismatch",
    severity: "error",
    message: `明细表 "${path}" 在 PC 与移动端的列集合不一致,投影以 PC 为准——另一端提交的行结构不符,提交将被服务端拒绝`
  };
}

export function issueCrossDeviceTableRowsMismatch(path: string): ProjectionIssue {
  return {
    path,
    code: "cross_device_table_rows_mismatch",
    severity: "error",
    message: `明细表 "${path}" 在 PC 与移动端的行模式或固定行配置不一致,投影以 PC 为准——另一端提交的行项目契约不符,提交将被服务端拒绝`
  };
}
