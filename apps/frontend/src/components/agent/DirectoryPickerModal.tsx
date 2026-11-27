import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { browseDirectories } from '../../api/files';
import type { DirectoryListing } from '../../api/files';

type Props = {
  onSelect: (path: string, name: string) => void;
  onClose: () => void;
};

function directoryName(path: string) {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || path;
}

export function DirectoryPickerModal({ onSelect, onClose }: Props) {
  const [listing, setListing] = useState<DirectoryListing | null>(null);
  const [request, setRequest] = useState<string | undefined>(undefined);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    browseDirectories(request)
      .then((data) => {
        if (!cancelled) {
          setListing(data);
          setDraft(data.path);
          setError('');
        }
      })
      .catch(() => {
        if (!cancelled) setError('目录加载失败，请确认后端服务已启动，或该目录有访问权限。');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [request]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const current = listing?.path || '';

  return (
    <div
      className="modal-mask"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="scope-modal dir-picker-modal" role="dialog" aria-modal="true" aria-labelledby="dir-picker-title">
        <header className="modal-header">
          <h2 id="dir-picker-title">选择工作空间</h2>
          <button className="icon-button" aria-label="关闭" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="modal-body">
          <p className="scope-hint">
            选择后，该工作空间目录下的文本文件会作为上下文提供给 Agent。隐藏目录与 node_modules 等依赖目录会自动跳过。
          </p>
          {listing && listing.shortcuts.length > 0 && (
            <div className="dir-shortcuts">
              {listing.shortcuts.map((item) => (
                <button key={item.path} className={item.path === current ? 'active' : ''} onClick={() => setRequest(item.path)}>
                  {item.name}
                </button>
              ))}
            </div>
          )}
          <div className="dir-path">
            <button
              className="small-button"
              disabled={!listing?.parent || loading}
              onClick={() => {
                if (listing?.parent) setRequest(listing.parent);
              }}
            >
              <Icon name="left" small />
              上一级
            </button>
            <input
              className="form-input dir-path-input"
              value={draft}
              aria-label="目录路径"
              placeholder="输入绝对路径后按回车跳转"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && draft.trim()) setRequest(draft.trim());
              }}
            />
          </div>
          {error && <p className="scope-error">{error}</p>}
          <ul className="scope-list dir-list">
            {listing?.directories.map((item) => (
              <li key={item.path}>
                <button className="dir-entry" onClick={() => setRequest(item.path)}>
                  <Icon name="folder" small />
                  <span>{item.name}</span>
                  <Icon name="right" small />
                </button>
              </li>
            ))}
            {!loading && !error && listing?.directories.length === 0 && <li className="scope-empty">该目录下没有子目录</li>}
            {loading && <li className="scope-empty">正在加载…</li>}
          </ul>
        </div>
        <footer className="modal-footer">
          <button className="secondary-button" onClick={onClose}>
            取消
          </button>
          <button className="primary-button" disabled={!current || loading} onClick={() => onSelect(current, directoryName(current))}>
            选择此工作空间
          </button>
        </footer>
      </section>
    </div>
  );
}
