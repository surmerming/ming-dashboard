import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { SearchScopeModal } from './SearchScopeModal';
import { FilePreviewModal } from './FilePreviewModal';
import { deleteFile } from '../../api/files';
import { pad } from '../../lib/date';
import { useFileRoots } from '../../hooks/useFileRoots';
import { useFileSearch } from '../../hooks/useFileSearch';
import type { FileSearchResult } from '../../types';

const badges: Record<string, { label: string; className: string }> = {
  md: { label: 'MD', className: 'badge-md' },
  markdown: { label: 'MD', className: 'badge-md' },
  pdf: { label: 'PDF', className: 'badge-pdf' },
  doc: { label: 'DOC', className: 'badge-doc' },
  docx: { label: 'DOC', className: 'badge-doc' },
  ts: { label: 'TS', className: 'badge-ts' },
  tsx: { label: 'TS', className: 'badge-ts' },
  yaml: { label: 'YAML', className: 'badge-yaml' },
  yml: { label: 'YAML', className: 'badge-yaml' },
};

function badgeFor(extension: string) {
  return badges[extension] ?? { label: extension ? extension.slice(0, 4).toUpperCase() : 'FILE', className: 'badge-file' };
}

function highlight(text: string, keyword: string) {
  if (!keyword) return text;
  const nodes: ReactNode[] = [];
  const lowerText = text.toLowerCase();
  const lowerKeyword = keyword.toLowerCase();
  let cursor = 0;
  let index = lowerText.indexOf(lowerKeyword);
  while (index >= 0) {
    if (index > cursor) nodes.push(text.slice(cursor, index));
    nodes.push(<mark key={index}>{text.slice(index, index + keyword.length)}</mark>);
    cursor = index + keyword.length;
    index = lowerText.indexOf(lowerKeyword, cursor);
  }
  if (!nodes.length) return text;
  nodes.push(text.slice(cursor));
  return nodes;
}

type Props = {
  onAddToAgent: (file: FileSearchResult) => void;
  showToast: (message: string) => void;
};

function formatModified(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return date.getFullYear() === new Date().getFullYear()
    ? `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`
    : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`;
}

export function SearchPage({ onAddToAgent, showToast }: Props) {
  const { query, setQuery, results, loading, failed, refresh } = useFileSearch();
  const scope = useFileRoots();
  const [scopeOpen, setScopeOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<FileSearchResult | null>(null);
  const [confirmId, setConfirmId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const keyword = query.trim();

  useEffect(() => {
    if (!confirmId) return;
    const timer = window.setTimeout(() => setConfirmId(''), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmId]);

  async function handleDelete(file: FileSearchResult) {
    if (deletingId || confirmId !== file.id) {
      setConfirmId(file.id);
      return;
    }
    setDeletingId(file.id);
    try {
      await deleteFile(file.id);
      showToast(`已删除 ${file.name}`);
      if (previewFile?.id === file.id) setPreviewFile(null);
      refresh();
    } catch {
      showToast('删除失败，请确认文件仍然存在且可写');
    } finally {
      setDeletingId('');
      setConfirmId('');
    }
  }

  return (
    <section className="search-page">
      <div className="search-hero">
        <h1>搜索文件</h1>
        <p>按文件名或文件内容模糊搜索本地文件</p>
        <div className="search-box">
          <Icon name="search" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="输入文件名或内容关键词，例如：需求计划"
            aria-label="搜索文件"
          />
          {query && (
            <button className="search-clear" aria-label="清空搜索" onClick={() => setQuery('')}>
              <Icon name="x" small />
            </button>
          )}
        </div>
      </div>

      <div className="search-results">
        <div className="search-scope">
          <span>
            <Icon name="folder" small />
            {scope.loading ? '正在加载搜索范围…' : scope.roots.length ? `${scope.roots.length} 个授权目录` : '尚未授权搜索目录'}
          </span>
          <button className="text-link" onClick={() => setScopeOpen(true)}>
            管理搜索范围
          </button>
        </div>
        {loading && <div className="search-hint">正在搜索…</div>}
        {!loading && failed && (
          <div className="search-empty">
            <Icon name="search" />
            <p>文件搜索暂不可用</p>
            <span>请确认后端服务已启动，并已授权可搜索目录。</span>
          </div>
        )}
        {!loading && !failed && results.length === 0 && (
          <div className="search-empty">
            <Icon name="search" />
            <p>{keyword ? '没有匹配的文件' : '还没有索引文件'}</p>
            <span>{keyword ? '试试其他关键词，或到「管理搜索范围」重新索引。' : '点击「管理搜索范围」授权目录，索引后即可搜索文件。'}</span>
          </div>
        )}
        {!loading &&
          !failed &&
          results.map((file) => {
            const badge = badgeFor(file.extension);
            return (
              <article
                className="search-result clickable"
                key={file.id}
                role="button"
                tabIndex={0}
                onClick={() => setPreviewFile(file)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setPreviewFile(file);
                  }
                }}
              >
                <span className={`file-badge ${badge.className}`}>{badge.label}</span>
                <div className="search-result-body">
                  <h2 className="search-result-name">{highlight(file.name, keyword)}</h2>
                  <p className="search-result-path">{highlight(file.directory, keyword)}</p>
                  {file.snippet && <p className="search-result-snippet">{highlight(file.snippet, keyword)}</p>}
                </div>
                <time className="search-result-time" dateTime={file.modifiedAt}>
                  {formatModified(file.modifiedAt)}
                </time>
                <button
                  className="small-button danger"
                  disabled={deletingId === file.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    void handleDelete(file);
                  }}
                >
                  {deletingId === file.id ? '删除中…' : confirmId === file.id ? '确认删除' : '删除'}
                </button>
              </article>
            );
          })}
      </div>

      {scopeOpen && (
        <SearchScopeModal
          roots={scope.roots}
          loading={scope.loading}
          saving={scope.saving}
          indexing={scope.indexing}
          error={scope.error}
          summary={scope.summary}
          onAdd={async (path) => {
            const ok = await scope.add(path);
            if (ok) refresh();
            return ok;
          }}
          onRemove={scope.remove}
          onIndex={async () => {
            const result = await scope.index();
            if (result) refresh();
            return result;
          }}
          onClose={() => setScopeOpen(false)}
          showToast={showToast}
        />
      )}

      {previewFile && (
        <FilePreviewModal
          file={previewFile}
          onAddToAgent={() => {
            onAddToAgent(previewFile);
            setPreviewFile(null);
          }}
          onNotice={showToast}
          onClose={() => setPreviewFile(null)}
        />
      )}
    </section>
  );
}
