import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { previewAgentWrite, writeAgentResult } from '../../api/agent';

export type AgentResultSelection = {
  id: string;
  taskId?: string;
  title: string;
  prompt: string;
  content: string;
  savable: boolean;
  retryable: boolean;
  inputFiles: string[];
  outputFiles: string[];
};

type Props = {
  result: AgentResultSelection;
  onClose: () => void;
  onNotice: (message: string) => void;
  onSaved: () => void;
  onRetry: (prompt: string) => void;
};

function defaultSavePath() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `~/Documents/ming-agent/agent-result-${stamp}.md`;
}

export function AgentResultModal({ result, onClose, onNotice, onSaved, onRetry }: Props) {
  const [path, setPath] = useState(defaultSavePath);
  const [saving, setSaving] = useState(false);
  const [overwriteConfirmed, setOverwriteConfirmed] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.content);
      onNotice('结果已复制');
    } catch {
      onNotice('复制失败，请在预览中手动复制');
    }
  }

  async function save() {
    const target = path.trim();
    if (!target || saving) return;
    setSaving(true);
    setError('');
    try {
      const preview = await previewAgentWrite(target, result.content);
      if (preview.requiresConfirmation && !overwriteConfirmed) {
        setOverwriteConfirmed(true);
        return;
      }
      const written = await writeAgentResult(target, result.content, overwriteConfirmed, result.taskId);
      onNotice(`结果已保存到 ${written.path}`);
      onSaved();
      onClose();
    } catch {
      setError('保存失败，请检查路径是否有效、目录是否有写入权限。');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-mask"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="agent-result-modal" role="dialog" aria-modal="true" aria-labelledby="agent-result-title">
        <header className="modal-header">
          <h2 id="agent-result-title">{result.title}</h2>
          <button className="icon-button" aria-label="关闭" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="modal-body">
          <div className="agent-result-prompt">
            <span>任务</span>
            <p>{result.prompt}</p>
          </div>
          {result.inputFiles.length > 0 && (
            <div className="agent-result-file-group">
              <span>读取文件</span>
              <div>
                {result.inputFiles.map((file) => (
                  <span key={file} title={file}>
                    {file.split(/[\\/]/).pop()}
                  </span>
                ))}
              </div>
            </div>
          )}
          {result.outputFiles.length > 0 && (
            <div className="agent-result-file-group saved">
              <span>已保存结果</span>
              <div>
                {result.outputFiles.map((file) => (
                  <span key={file} title={file}>
                    {file}
                  </span>
                ))}
              </div>
            </div>
          )}
          <pre className="agent-output-preview">{result.content}</pre>
          {result.savable && (
            <div className="agent-save-panel">
              <div className="form-field">
                <label htmlFor="agent-save-path">保存路径</label>
                <input
                  className="form-input"
                  id="agent-save-path"
                  value={path}
                  onChange={(event) => {
                    setPath(event.target.value);
                    setOverwriteConfirmed(false);
                    setError('');
                  }}
                  placeholder="~/Documents/ming-agent/result.md"
                />
              </div>
              <p className="settings-hint">默认保存为新的 Markdown 文件；如果路径已存在，需要再次确认才会覆盖。</p>
              {overwriteConfirmed && <p className="agent-overwrite-warning">该文件已存在。再次点击“确认覆盖保存”将替换原文件内容。</p>}
              {error && <p className="settings-error">{error}</p>}
            </div>
          )}
        </div>
        <footer className="modal-footer">
          <button className="secondary-button" onClick={onClose}>
            关闭
          </button>
          <button className="secondary-button" onClick={() => void copy()}>
            复制结果
          </button>
          {result.retryable && (
            <button className="secondary-button" onClick={() => onRetry(result.prompt)}>
              重试任务
            </button>
          )}
          {result.savable && (
            <button className="primary-button" disabled={!path.trim() || saving} onClick={() => void save()}>
              {saving ? '处理中…' : overwriteConfirmed ? '确认覆盖保存' : '保存结果'}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
