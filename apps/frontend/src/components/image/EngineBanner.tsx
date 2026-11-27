import type { EngineStatus } from './types';

const LABEL: Record<string, string> = {
  absent: '引擎未安装',
  installing: '正在安装引擎',
  ready: '本地引擎就绪',
  degraded: '引擎可用（AI 组件未安装）',
  failed: '引擎安装失败',
};

type Props = {
  status: EngineStatus | null;
  error: string | null;
  busy: boolean;
  onInstall: (tier: 'core' | 'all') => void;
  onCancel: () => void;
  onRetry: () => void;
};

export function EngineBanner({ status, error, busy, onInstall, onCancel, onRetry }: Props) {
  if (!status) {
    return (
      <div className="img-engine">
        <span className="img-engine-dot" />
        <span className="img-engine-tag">{error ? '无法连接本地引擎' : '正在检查本地引擎…'}</span>
        {error && (
          <button className="img-engine-ghost" onClick={onRetry}>
            重试
          </button>
        )}
        {error && <p className="img-engine-error">{error}</p>}
      </div>
    );
  }

  const state = status.state;
  const installing = state === 'installing' || Boolean(status.install?.installing);
  const stage = status.install?.installing;

  return (
    <div className="img-engine">
      <span className={`img-engine-dot ${state}`} />
      <span className="img-engine-tag">
        {LABEL[state] || state}
        {installing && stage ? ` · ${stage === 'core' ? '压缩组件' : '抠图与修复组件'}` : ''}
      </span>

      {state === 'absent' && (
        <>
          <button className="img-engine-primary" disabled={busy} onClick={() => onInstall('all')}>
            {busy ? '正在启动…' : '安装引擎（含抠图修复）'}
          </button>
          <button className="img-engine-ghost" disabled={busy} onClick={() => onInstall('core')}>
            只装压缩所需
          </button>
        </>
      )}

      {state === 'degraded' && (
        <button className="img-engine-primary" disabled={busy} onClick={() => onInstall('all')}>
          {busy ? '正在启动…' : '安装抠图与修复组件'}
        </button>
      )}

      {state === 'failed' && (
        <button className="img-engine-primary" disabled={busy} onClick={() => onInstall('all')}>
          重试安装
        </button>
      )}

      {installing && (
        <button className="img-engine-ghost" onClick={onCancel}>
          取消安装
        </button>
      )}

      {state === 'ready' && (
        <span className="img-engine-meta">
          修复 {status.engines.inpaint} · 抠图 {status.engines.background}
        </span>
      )}

      {installing && status.install?.message && <span className="img-engine-meta img-engine-progress">{status.install.message}</span>}

      {(state === 'absent' || state === 'degraded' || state === 'failed') && (
        <p>引擎是本机的一个 Python 服务，只装一次。压缩只需 50MB；抠图与去水印要额外下载 torch / rembg 与模型权重。</p>
      )}

      {!installing && state !== 'ready' && status.lastError && <p className="img-engine-error">{status.lastError}</p>}
      {error && <p className="img-engine-error">{error}</p>}
    </div>
  );
}
