import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { fetchFilePreview, openLocalFile, shortenHome } from '../../api/files';
import { buildPreviewDocument, HTML_EXTENSIONS, LANGUAGE_BY_EXTENSION, MARKDOWN_EXTENSIONS } from '../../lib/previewDocument';
import type { FileSearchResult } from '../../types';

const PREVIEWABLE = new Set([...MARKDOWN_EXTENSIONS, ...HTML_EXTENSIONS, ...Object.keys(LANGUAGE_BY_EXTENSION)]);

type Props = {
  file: FileSearchResult;
  onAddToAgent: () => void;
  onNotice: (message: string) => void;
  onClose: () => void;
};

type PreviewState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; extension: string; content: string };

export function FilePreviewModal({ file, onAddToAgent, onNotice, onClose }: Props) {
  const [state, setState] = useState<PreviewState>({ status: 'loading' });
  const [fullscreen, setFullscreen] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (fullscreen) setFullscreen(false);
      else onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [fullscreen, onClose]);

  useEffect(() => {
    if (!PREVIEWABLE.has(file.extension)) {
      setState({ status: 'error', message: '暂不支持预览该文件类型，目前支持 Markdown、HTML、纯文本和常见代码文件。' });
      return;
    }
    let alive = true;
    setState({ status: 'loading' });
    fetchFilePreview(file.id)
      .then((preview) => {
        if (alive) setState({ status: 'ready', extension: preview.extension, content: preview.content });
      })
      .catch(() => {
        if (alive) setState({ status: 'error', message: '预览失败，请确认文件仍然存在后重试。' });
      });
    return () => {
      alive = false;
    };
  }, [file.id, file.extension]);

  const directory = file.path.slice(0, Math.max(file.path.lastIndexOf('/'), 0));
  const documentSource = state.status === 'ready' ? buildPreviewDocument(state.extension, state.content) : '';

  async function openInBrowser() {
    if (state.status !== 'ready' || opening) return;
    setOpening(true);
    try {
      await openLocalFile(file.id);
    } catch {
      onNotice('打开失败，请确认文件仍然存在且后端服务已启动');
    } finally {
      setOpening(false);
    }
  }

  return (
    <div
      className={`modal-mask${fullscreen ? ' preview-mask-full' : ''}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={`preview-modal${fullscreen ? ' fullscreen' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="preview-modal-title"
      >
        <header className="modal-header preview-header">
          <div className="preview-title">
            <h2 id="preview-modal-title">{file.name}</h2>
            <p title={file.path}>{shortenHome(directory)}</p>
          </div>
          <div className="preview-actions">
            {state.status === 'ready' && (
              <button className="small-button" title="用本地文件地址在浏览器打开" disabled={opening} onClick={() => void openInBrowser()}>
                {opening ? '打开中…' : '浏览器打开'}
              </button>
            )}
            <button className="small-button" onClick={onAddToAgent}>
              加入 Agent
            </button>
            <button className="small-button" onClick={() => setFullscreen((value) => !value)}>
              {fullscreen ? '退出全屏' : '全屏'}
            </button>
            <button className="icon-button" aria-label="关闭预览" onClick={onClose}>
              <Icon name="x" />
            </button>
          </div>
        </header>
        <div className="preview-body">
          {state.status === 'loading' && <p className="preview-hint">正在加载预览…</p>}
          {state.status === 'error' && <p className="preview-hint">{state.message}</p>}
          {state.status === 'ready' && (
            <iframe
              className="preview-frame"
              title={file.name}
              sandbox={HTML_EXTENSIONS.has(state.extension) ? 'allow-scripts' : ''}
              srcDoc={documentSource}
            />
          )}
        </div>
      </section>
    </div>
  );
}
