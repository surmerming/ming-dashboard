import { useEffect, useRef, useState } from 'react';
import { useServices } from '../../hooks/useServices';
import { getServiceLogs, type Service } from '../../api/services';
import { Icon } from '../Icon';
import type { ServiceStatus } from '../../api/services';

const STATUS_LABEL: Record<ServiceStatus, string> = {
  running: '运行中',
  starting: '启动中',
  stopped: '已停止',
};

function formatStartedAt(timestamp: number | null): string {
  if (!timestamp) return '';
  const date = new Date(timestamp * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function LogsDialog({ service, onClose }: { service: Service; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const result = await getServiceLogs(service.id, 400);
      setLines(result.lines);
    } catch {
      // 忽略单次拉取失败，下一轮重试
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    void load();
    const timer = window.setInterval(() => void load(), 2000);
    return () => {
      window.clearInterval(timer);
      el.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service.id]);

  useEffect(() => {
    const pre = preRef.current;
    if (pre) pre.scrollTop = pre.scrollHeight;
  }, [lines]);

  return (
    <dialog
      ref={dialog}
      className="svc-logs-dialog"
      aria-labelledby="svc-logs-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div>
        <header>
          <strong id="svc-logs-title">{service.name} · 日志</strong>
          <button onClick={onClose} aria-label="关闭">
            <Icon name="x" small />
          </button>
        </header>
        <p className="svc-logs-meta">
          {service.access_url} · 每 2 秒自动刷新
          {loading && <span>（读取中…）</span>}
        </p>
        <pre ref={preRef}>{lines.length ? lines.join('\n') : '暂无日志输出'}</pre>
      </div>
    </dialog>
  );
}

export function ServicesPage({ showToast }: { showToast: (message: string) => void }) {
  const { services, mineRoot, loading, error, busy, refresh, start, stop } = useServices(showToast);
  const [logsFor, setLogsFor] = useState<Service | null>(null);

  function openAccess(service: Service) {
    window.open(service.access_url, '_blank', 'noopener');
  }

  return (
    <section className="services-page">
      <div className="page-heading">
        <div>
          <h1>服务管理</h1>
          <p>
            管理 {mineRoot || '本地 mine 目录'} 下的服务，支持启动、暂停与访问。当前支持 {services.length} 个服务。
          </p>
        </div>
        <button className="svc-refresh" onClick={() => void refresh()} disabled={loading}>
          <Icon name="sync" small />
          刷新
        </button>
      </div>

      {error && (
        <p className="svc-alert" role="alert">
          {error}
        </p>
      )}

      <div className="svc-grid">
        {services.map((service) => {
          const running = service.status !== 'stopped';
          return (
            <article key={service.id} className="svc-card" data-status={service.status}>
              <header className="svc-card-head">
                <span className="svc-card-icon">
                  <Icon name="server" />
                </span>
                <div className="svc-card-title">
                  <h2>{service.name}</h2>
                  <code>{service.id}</code>
                </div>
                <span className={`svc-badge svc-badge-${service.status}`}>{STATUS_LABEL[service.status]}</span>
              </header>

              <p className="svc-desc">{service.description}</p>

              <dl className="svc-meta">
                <div>
                  <dt>访问地址</dt>
                  <dd>
                    <button className="svc-link" onClick={() => openAccess(service)} disabled={!service.ready}>
                      {service.access_url}
                      <Icon name="external" small />
                    </button>
                  </dd>
                </div>
                <div>
                  <dt>端口</dt>
                  <dd>{service.ports.join(' / ')}</dd>
                </div>
                <div>
                  <dt>目录</dt>
                  <dd className="svc-path" title={service.path}>
                    {service.path}
                  </dd>
                </div>
                {service.started_at && (
                  <div>
                    <dt>启动于</dt>
                    <dd>{formatStartedAt(service.started_at)}</dd>
                  </div>
                )}
              </dl>

              <footer className="svc-actions">
                {running ? (
                  <button className="svc-btn svc-btn-warn" disabled={!!busy[service.id]} onClick={() => void stop(service.id)}>
                    <Icon name="pause" small />
                    {busy[service.id] ? '暂停中…' : '暂停'}
                  </button>
                ) : (
                  <button className="svc-btn svc-btn-primary" disabled={!!busy[service.id]} onClick={() => void start(service.id)}>
                    <Icon name="play" small />
                    {busy[service.id] ? '启动中…' : '启动'}
                  </button>
                )}
                <button className="svc-btn" disabled={!service.ready} onClick={() => openAccess(service)}>
                  <Icon name="external" small />
                  访问
                </button>
                <button className="svc-btn" onClick={() => setLogsFor(service)}>
                  日志
                </button>
              </footer>
            </article>
          );
        })}
      </div>

      {!services.length && !error && <p className="svc-empty">{loading ? '正在读取服务列表…' : '暂无可用服务'}</p>}

      {logsFor && <LogsDialog service={logsFor} onClose={() => setLogsFor(null)} />}
    </section>
  );
}
