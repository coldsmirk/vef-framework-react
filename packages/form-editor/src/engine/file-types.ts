/**
 * A named group of file formats an upload can be limited to.
 */
export interface FileTypePreset {
  value: string;
  label: string;
  /**
   * The formats the group covers, in the designer's words.
   */
  formats: string;
  /**
   * What the group stands for in an `accept` attribute.
   */
  tokens: readonly string[];
}

export const FILE_TYPE_PRESETS: readonly FileTypePreset[] = [
  {
    value: "image",
    label: "图片",
    formats: "jpg、png 等",
    tokens: ["image/*"]
  },
  {
    value: "pdf",
    label: "PDF",
    formats: "pdf",
    tokens: [".pdf"]
  },
  {
    value: "word",
    label: "Word 文档",
    formats: "doc、docx",
    tokens: [".doc", ".docx"]
  },
  {
    value: "excel",
    label: "Excel 表格",
    formats: "xls、xlsx",
    tokens: [".xls", ".xlsx"]
  },
  {
    value: "ppt",
    label: "PPT 演示",
    formats: "ppt、pptx",
    tokens: [".ppt", ".pptx"]
  },
  {
    value: "text",
    label: "文本文件",
    formats: "txt",
    tokens: [".txt"]
  },
  {
    value: "archive",
    label: "压缩包",
    formats: "zip、rar、7z",
    tokens: [".zip", ".rar", ".7z"]
  },
  {
    value: "audio",
    label: "音频",
    formats: "mp3、wav 等",
    tokens: ["audio/*"]
  },
  {
    value: "video",
    label: "视频",
    formats: "mp4、mov 等",
    tokens: ["video/*"]
  }
];

const PRESETS_BY_VALUE: ReadonlyMap<string, FileTypePreset> = new Map(FILE_TYPE_PRESETS.map(preset => [preset.value, preset]));

const EXTENSION_PATTERN = /^\.[\w+-]+(?:\.[\w+-]+)*$/;

const MIME_PATTERN = /^[\w.+-]+\/(?:\*|[\w.+-]+)$/;

/**
 * Read an `accept` attribute as the presets it covers in full, then whatever
 * else it lists, token by token.
 */
export function parseFileTypes(accept: string | undefined): string[] {
  const tokens = new Set((accept ?? "").split(",").map(token => token.trim().toLowerCase()).filter(token => token.length > 0));
  const presets = FILE_TYPE_PRESETS.filter(preset => preset.tokens.every(token => tokens.has(token)));
  const covered = new Set(presets.flatMap(preset => preset.tokens));

  return [...presets.map(preset => preset.value), ...tokens.difference(covered)];
}

/**
 * The `accept` tokens one picked preset or typed format stands for: a bare
 * `dwg` is the extension `.dwg`. Text that names no format gives none.
 */
function tokensOf(value: string): readonly string[] {
  const preset = PRESETS_BY_VALUE.get(value);

  if (preset !== undefined) {
    return preset.tokens;
  }

  const text = value.trim().toLowerCase();

  if (MIME_PATTERN.test(text)) {
    return [text];
  }

  const extension = text.startsWith(".") ? text : `.${text}`;

  return EXTENSION_PATTERN.test(extension) ? [extension] : [];
}

/**
 * Write presets and formats back as an `accept` attribute, or `undefined` when
 * they limit nothing.
 */
export function formatFileTypes(values: readonly string[]): string | undefined {
  const tokens = new Set(values.flatMap(value => tokensOf(value)));

  return tokens.size === 0 ? undefined : [...tokens].join(",");
}
