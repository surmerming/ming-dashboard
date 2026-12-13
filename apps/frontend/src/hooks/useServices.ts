import { useCallback, useEffect, useRef, useState } from 'react';
import { listServices, startService, stopService, type Service, type ServicesCatalog } from '../api/services';

const EMPTY: ServicesCatalog = { items: [], mine_root: '', supported: [] };

export function useServices(showToast: (message: string) => void) {
  const [data, setData] = useState<ServicesCatalog>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const timer = useRef<number | null>(null);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const result = await listServices();
      setData(result);
      setError('');
    } catch {
      setError('无法读取服务状态，请确认本地后端已启动');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // 首次加载
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // 轮询：有服务处于启动中时加快刷新，否则低频保活
  useEffect(() => {
    if (timer.current) window.clearInterval(timer.current);
    const starting = data.items.some((item) => item.status === 'starting');
    timer.current = window.setInterval(() => void refresh(true), starting ? 1500 : 5000);
    return () => {
      if (timer.current) {
        window.clearInterval(timer.current);
        timer.current = null;
      }
    };
  }, [data.items, refresh]);

  const setBusyFor = useCallback((id: string, value: boolean) => {
    setBusy((prev) => ({ ...prev, [id]: value }));
  }, []);

  const start = useCallback(
    async (id: string) => {
      setBusyFor(id, true);
      try {
        await startService(id);
        showToast('服务启动中，端口就绪后可访问');
      } catch {
        showToast('启动失败，请查看服务日志');
        setError('启动失败');
      } finally {
        setBusyFor(id, false);
        void refresh(true);
      }
    },
    [refresh, setBusyFor, showToast],
  );

  const stop = useCallback(
    async (id: string) => {
      setBusyFor(id, true);
      try {
        await stopService(id);
        showToast('服务已暂停');
      } catch {
        showToast('暂停失败，请稍后重试');
      } finally {
        setBusyFor(id, false);
        void refresh(true);
      }
    },
    [refresh, setBusyFor, showToast],
  );

  return {
    services: data.items as Service[],
    mineRoot: data.mine_root,
    supported: data.supported,
    loading,
    error,
    busy,
    refresh,
    start,
    stop,
  };
}
