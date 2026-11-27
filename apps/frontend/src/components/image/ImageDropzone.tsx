import { useEffect, useRef, useState } from 'react';
import { Icon } from '../Icon';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';

type Props = {
  onPick: (file: File) => void;
  maxBytes: number;
  disabled?: boolean;
};

export function ImageDropzone({ onPick, maxBytes, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const acceptFile = (file: File) => {
    if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) {
      setHint('暂不支持该文件类型，请上传 JPG / PNG / WebP / HEIC');
      return;
    }
    if (file.size > maxBytes) {
      setHint(`文件超过 ${(maxBytes / 1024 / 1024).toFixed(1)}MB 上限，请先压缩或裁剪后再上传`);
      return;
    }
    setHint(null);
    onPick(file);
  };

  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file) acceptFile(file);
  };

  useEffect(() => {
    if (disabled) return;
    const onPaste = (event: ClipboardEvent) => {
      const item = Array.from(event.clipboardData?.items ?? []).find((value) => value.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (!file) return;
      event.preventDefault();
      acceptFile(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, maxBytes, onPick]);

  return (
    <div
      className={`img-drop${dragging ? ' dragging' : ''}${disabled ? ' disabled' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !disabled) inputRef.current?.click();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled) pick(event.dataTransfer.files);
      }}
    >
      <div className="img-drop-ico">
        <Icon name="upload" />
      </div>
      <div className="img-drop-t">把图片拖到这里，或点击选择</div>
      <div className="img-drop-s">支持 JPG / PNG / WebP / HEIC，也可以直接 Ctrl+V 粘贴</div>
      <button
        className="img-pick"
        type="button"
        disabled={disabled}
        onClick={(event) => {
          event.stopPropagation();
          inputRef.current?.click();
        }}
      >
        选择图片
      </button>
      <div className="img-drop-limit">单张上限 {(maxBytes / 1024 / 1024).toFixed(1)} MB</div>
      {hint && <div className="img-drop-error">{hint}</div>}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(event) => {
          pick(event.target.files);
          event.currentTarget.value = '';
        }}
      />
    </div>
  );
}
