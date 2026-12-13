import { useCallback, useEffect, useRef, useState } from 'react';
import { apiBaseUrl, apiFetch } from '../../lib/api';
import { Icon } from '../Icon';

const names = { preset: '预设音色', design: '声音设计', clone: '声音克隆' };
const labels = {
  offline: '未启动',
  starting: '模型加载中',
  running: '运行中',
  stopping: '正在暂停',
  occupied: '端口占用或无响应',
  missing: '请检查启动脚本',
  failed: '启动失败，请查看后端日志',
};
type Mode = keyof typeof names;
type Service = { id: Mode; url: string; state: keyof typeof labels };

export function AudioPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [selected, select] = useState<Mode>('preset');
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const revision = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++revision.current;
    try {
      const data = await apiFetch<Service[]>('/api/audio', { signal: AbortSignal.timeout(6000) });
      if (request !== revision.current) return;
      setServices(data);
      setUnavailable(false);
    } catch {
      if (request === revision.current) setUnavailable(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 3000);
    return () => {
      window.clearInterval(timer);
    };
  }, [refresh]);

  async function change(id: Mode, action: 'start' | 'stop') {
    setBusy(id);
    setError('');
    if (action === 'start') select(id);
    try {
      const response = await fetch(`${await apiBaseUrl()}/api/audio/${id}/${action}`, {
        method: 'POST',
        headers: { 'X-Ming-Audio': '1' },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        const data = await response.json();
        setError(typeof data.detail === 'string' ? data.detail : '操作失败，请检查后端日志');
      }
    } catch {
      setError('操作未确认，请检查后端连接和服务状态。');
    } finally {
      await refresh();
      setBusy(null);
    }
  }

  const current = services.find((service) => service.id === selected);
  return (
    <section className="audio-page">
      <div className="page-heading">
        <div>
          <h1>音频生成</h1>
          <p>Qwen3-TTS · 本机运行，暂停会中断当前生成并释放模型内存。</p>
        </div>
      </div>
      <div className="audio-services">
        {services.map(({ id, state, url }) => {
          const active = state === 'running' || state === 'starting';
          const disabled = unavailable || !!busy || ['occupied', 'missing', 'stopping'].includes(state);
          return (
            <div className="audio-service" key={id} data-selected={selected === id}>
              <button className="audio-mode" aria-pressed={selected === id} onClick={() => select(id)}>
                <strong>{names[id]}</strong>
                <span data-state={state}>
                  {labels[state]} · {new URL(url).port}
                </span>
              </button>
              <button
                className="audio-action"
                data-active={active}
                disabled={disabled}
                aria-label={`${active ? '暂停' : '启动'}${names[id]}`}
                onClick={() => void change(id, active ? 'stop' : 'start')}
              >
                <Icon small name={active ? 'pause' : 'play'} />
                {busy === id ? '处理中' : active || state === 'stopping' ? '暂停' : '启动'}
              </button>
            </div>
          );
        })}
      </div>
      {(unavailable || error) && <p role="alert">{unavailable ? '无法获取音频服务状态，请检查工作台后端。' : error}</p>}
      {services
        .filter(({ state }) => state === 'running')
        .map(({ id, url }) => (
          <div key={id} hidden={selected !== id}>
            <div className="audio-toolbar">
              <strong>{names[id]}</strong>
              <a href={url} target="_blank" rel="noreferrer">
                在新窗口打开 ↗
              </a>
            </div>
            <iframe title={names[id]} src={url} allow="microphone; autoplay" />
          </div>
        ))}
      {current?.state !== 'running' && !unavailable && (
        <div className="audio-empty" role="status">
          <Icon name="audio" />
          {current ? `${names[selected]} · ${labels[current.state]}` : '正在检查本机服务…'}
          {current?.state === 'offline' && <span>点击上方“启动”，加载后将在这里显示生成界面。</span>}
        </div>
      )}
    </section>
  );
}
