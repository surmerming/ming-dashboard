import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { shortenHome } from '../../api/files';
import type { FileRoot, IndexSummary } from '../../api/files';

type Props = {
  roots: FileRoot[];
  loading: boolean;
  saving: boolean;
  indexing: boolean;
  error: string;
  summary: IndexSummary | null;
  onAdd: (path: string) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onIndex: () => Promise<IndexSummary | null>;
  onClose: () => void;
  showToast: (message: string) => void;
};

export function SearchScopeModal({
  roots,
  loading,
  saving,
  indexing,
  error,
  summary,
  onAdd,
  onRemove,
  onIndex,
  onClose,
  showToast,
}: Props) {
  const [path, setPath] = useState('');

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  async function handleAdd() {
    const value = path.trim();
    if (!value || saving) return;
    if (await onAdd(value)) {
      setPath('');
      showToast('已添加授权目录');
    }
  }

  async function handleRemove(id: string) {
    if (saving) return;
    if (await onRemove(id)) showToast('已移除授权目录');
  }

  async function handleIndex() {
    const result = await onIndex();
    if (result) showToast(`索引完成：扫描 ${result.scanned} 个文件`);
  }

  return (
    <div
      className="modal-mask"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="scope-modal" role="dialog" aria-modal="true" aria-labelledby="scope-modal-title">
        <header className="modal-header">
          <h2 id="scope-modal-title">搜索范围</h2>
          <button className="icon-button" aria-label="关闭" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="modal-body">
          <p className="scope-hint">
            授权目录中的文件会被索引后参与搜索。隐藏目录、node_modules 等依赖目录会自动跳过，移除目录不会删除磁盘上的原始文件。
          </p>
          <div className="scope-add">
            <input
              className="form-input"
              autoFocus
              value={path}
              placeholder="例如：~/Documents 或 /Users/you/notes"
              aria-label="授权目录路径"
              onChange={(event) => setPath(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void handleAdd();
              }}
            />
            <button className="primary-button" disabled={saving || !path.trim()} onClick={() => void handleAdd()}>
              添加
            </button>
          </div>
          {error && <p className="scope-error">{error}</p>}
          <ul className="scope-list">
            {roots.map((root) => (
              <li key={root.id}>
                <Icon name="folder" small />
                <span title={root.path}>{shortenHome(root.path)}</span>
                <button className="small-button danger" disabled={saving} onClick={() => void handleRemove(root.id)}>
                  移除
                </button>
              </li>
            ))}
            {!loading && !roots.length && <li className="scope-empty">还没有授权目录</li>}
            {loading && <li className="scope-empty">正在加载…</li>}
          </ul>
          {summary && (
            <p className="scope-summary">
              索引完成：扫描 {summary.scanned} 个文件，更新 {summary.indexed} 个索引。
            </p>
          )}
        </div>
        <footer className="modal-footer">
          <button className="secondary-button" onClick={onClose}>
            关闭
          </button>
          <button className="primary-button" disabled={indexing || !roots.length} onClick={() => void handleIndex()}>
            {indexing ? '索引中…' : '开始索引'}
          </button>
        </footer>
      </section>
    </div>
  );
}
