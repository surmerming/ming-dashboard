import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { getDeepSeekSettings, saveDeepSeekApiKey } from '../../api/settings';

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
};

export function SettingsModal({ open, onClose, onSaved }: Props) {
  const [apiKey, setApiKey] = useState('');
  const [configured, setConfigured] = useState(false);
  const [preview, setPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setApiKey('');
    setError('');
    setLoading(true);
    getDeepSeekSettings()
      .then((result) => {
        setConfigured(result.configured);
        setPreview(result.preview);
      })
      .catch(() => setError('无法读取设置，请确认后端服务已启动。'))
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, onClose]);

  if (!open) return null;

  async function submit() {
    const value = apiKey.trim();
    if (!value || saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await saveDeepSeekApiKey(value);
      setConfigured(result.configured);
      setPreview(result.preview);
      setApiKey('');
      onSaved();
    } catch {
      setError('保存失败，请稍后重试。');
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
      <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
        <header className="modal-header">
          <h2 id="settings-modal-title">设置</h2>
          <button className="icon-button" aria-label="关闭" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="modal-body">
          <div className="settings-section">
            <h3>DeepSeek API</h3>
            <p className="settings-hint">办公 Agent 通过 DeepSeek 模型执行任务。API Key 保存在本机后端，不会写入日志。</p>
            <div className="form-field">
              <label htmlFor="settings-api-key">API Key</label>
              <input
                className="form-input"
                id="settings-api-key"
                type="password"
                autoFocus
                value={apiKey}
                placeholder={configured ? `已配置 ${preview}，输入新的 Key 可替换` : 'sk-...'}
                onChange={(event) => setApiKey(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void submit();
                }}
              />
            </div>
            {loading && <p className="settings-status">读取中…</p>}
            {!loading && configured && <p className="settings-status ok">已配置 {preview}</p>}
            {!loading && !configured && <p className="settings-status warn">尚未配置，保存后即可使用办公 Agent。</p>}
            {error && <p className="settings-error">{error}</p>}
          </div>
        </div>
        <footer className="modal-footer">
          <button className="secondary-button" onClick={onClose}>
            取消
          </button>
          <button className="primary-button" disabled={!apiKey.trim() || saving} onClick={() => void submit()}>
            {saving ? '保存中…' : '保存设置'}
          </button>
        </footer>
      </section>
    </div>
  );
}
