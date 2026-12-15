import type { DragEvent } from "react";

import { Button, Icon, Input, Modal, showSuccessMessage } from "@vef-framework-react/components";
import { useMutation, useQueryClient } from "@vef-framework-react/core";
import { ClipboardPasteIcon, FileKeyIcon, UploadIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import { useLicenseApi } from "../../api";
import { DeploymentCodeChip } from "./deployment-code";
import {
  dialogCodeCss,
  dialogIntroCss,
  dropHintCss,
  dropIconCss,
  dropLinkCss,
  dropTextCss,
  dropzoneActiveCss,
  dropzoneCss,
  fileIconCss,
  fileMetaCss,
  fileNameCss,
  fileRowCss,
  fileTextCss,
  importActionsCss,
  importButtonsCss,
  importHintCss,
  importPanelCss,
  pasteCss,
  visuallyHiddenCss
} from "./styles";

interface ChosenFile {
  name: string;
  size: number;
  content: string;
}

function formatSize(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

export interface ImportPanelProps {
  /**
   * Called once the license is imported and the status refreshed.
   */
  onImported?: () => void;
  /**
   * Shows a cancel action beside the import, for a panel inside a dialog.
   */
  onCancel?: () => void;
}

/**
 * Takes a license as a chosen or dropped file, or as pasted text, and imports
 * it.
 */
export function ImportPanel({ onImported, onCancel }: ImportPanelProps) {
  const api = useLicenseApi();
  const client = useQueryClient();
  const inputId = useId();
  const [file, setFile] = useState<ChosenFile>();
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);

  const content = file?.content ?? (pasting ? text.trim() : "");

  const mutation = useMutation({
    mutationFn: api.importLicense,
    onSuccess: async () => {
      setFile(undefined);
      setText("");
      setPasting(false);
      showSuccessMessage("授权已导入");
      await Promise.all(
        [api.getLicenseStatus.key, api.getLicenseSummary.key, api.findGrantedItems.key].map(key => client.invalidateQueries({ queryKey: [key] }))
      );
      onImported?.();
    }
  });

  async function choose(picked: File | undefined) {
    if (picked) {
      setFile({
        name: picked.name,
        size: picked.size,
        content: await picked.text()
      });
    }
  }

  function drop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    void choose(event.dataTransfer.files[0]);
  }

  function renderSource() {
    if (file) {
      return (
        <div css={fileRowCss}>
          <span css={fileIconCss}><Icon component={FileKeyIcon} fontSize={15} strokeWidth={1.75} /></span>

          <div css={fileTextCss}>
            <div css={fileNameCss}>{file.name}</div>

            <div css={fileMetaCss}>
              {formatSize(file.size)}
              {" "}
              · 待导入
            </div>
          </div>

          <Button
            aria-label="移除授权文件"
            icon={<Icon component={XIcon} />}
            size="small"
            type="text"
            onClick={() => setFile(undefined)}
          />
        </div>
      );
    }

    if (pasting) {
      return (
        <Input.TextArea
          autoFocus
          aria-label="授权文件内容"
          css={pasteCss}
          placeholder={"-----BEGIN VEF LICENSE-----\nSignature: …\n\n…\n-----END VEF LICENSE-----"}
          spellCheck={false}
          value={text}
          onChange={event => setText(event.target.value)}
        />
      );
    }

    return (
      <label
        css={[dropzoneCss, dragging && dropzoneActiveCss]}
        htmlFor={inputId}
        onDragLeave={() => setDragging(false)}
        onDragOver={event => {
          event.preventDefault();
          setDragging(true);
        }}
        onDrop={drop}
      >
        <span css={dropIconCss}><Icon component={UploadIcon} fontSize={15} strokeWidth={1.75} /></span>

        <span css={dropTextCss}>
          <span>将授权文件拖到此处，或</span>
          <span css={dropLinkCss}>点击选择</span>
        </span>

        <span css={dropHintCss}>厂商提供的 .lic 授权文件</span>

        <input
          accept=".lic,.txt"
          aria-label="授权文件"
          css={visuallyHiddenCss}
          id={inputId}
          type="file"
          onChange={event => {
            void choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
    );
  }

  return (
    <div css={importPanelCss}>
      {renderSource()}

      <div css={importActionsCss}>
        {file
          ? <span css={importHintCss}>导入后立即生效</span>
          : (
              <Button
                icon={<Icon component={pasting ? UploadIcon : ClipboardPasteIcon} />}
                type="text"
                onClick={() => setPasting(open => !open)}
              >
                {pasting ? "改为选择授权文件" : "改为粘贴授权内容"}
              </Button>
            )}

        <div css={importButtonsCss}>
          {onCancel && <Button onClick={onCancel}>取消</Button>}

          <Button
            disabled={content === ""}
            icon={<Icon component={FileKeyIcon} />}
            loading={mutation.isPending}
            type="primary"
            onClick={() => mutation.mutate({ content })}
          >
            导入授权
          </Button>
        </div>
      </div>
    </div>
  );
}

export interface ImportDialogProps {
  open: boolean;
  deploymentCode: string;
  onClose: () => void;
}

/**
 * The import for a deployment that is licensed already: a renewal, or a change
 * of what is licensed.
 */
export function ImportDialog({
  open,
  deploymentCode,
  onClose
}: ImportDialogProps) {
  return (
    <Modal
      destroyOnHidden
      footer={null}
      open={open}
      title="导入授权"
      width={560}
      onCancel={onClose}
    >
      <p css={dialogIntroCss}>续期或调整应用范围时，导入厂商提供的新授权文件。导入后立即生效，新增或减少应用需重启服务。</p>
      <DeploymentCodeChip code={deploymentCode} css={dialogCodeCss} />
      <ImportPanel onCancel={onClose} onImported={onClose} />
    </Modal>
  );
}
