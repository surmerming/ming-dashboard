import { useEffect } from 'react';
import { Icon } from '../Icon';
import { buildPreviewDocument, HTML_EXTENSIONS } from '../../lib/previewDocument';

type Props = {
  name: string;
  extension: string;
  content: string;
  onClose: () => void;
};

export function AgentOutputModal({ name, extension, content, onClose }: Props) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <div
      className="modal-mask"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="preview-modal" role="dialog" aria-modal="true" aria-labelledby="agent-output-title">
        <header className="modal-header preview-header">
          <div className="preview-title">
            <h2 id="agent-output-title">{name}</h2>
            <p>Agent 生成结果</p>
          </div>
          <div className="preview-actions">
            <button className="icon-button" aria-label="关闭预览" onClick={onClose}>
              <Icon name="x" />
            </button>
          </div>
        </header>
        <div className="preview-body">
          <iframe
            className="preview-frame"
            title={name}
            sandbox={HTML_EXTENSIONS.has(extension) ? 'allow-scripts' : ''}
            srcDoc={buildPreviewDocument(extension, content)}
          />
        </div>
      </section>
    </div>
  );
}
