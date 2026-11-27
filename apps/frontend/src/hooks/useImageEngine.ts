import { useCallback, useEffect, useState } from 'react';
import { imageApi } from '../lib/imageApi';
import type { EngineStatus } from '../components/image/types';

export function useImageEngine() {
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await imageApi.engine();
      setStatus(next);
      setError(null);
      return next;
    } catch (err) {
      setError(err instanceof Error ? err.message : '无法读取本地引擎状态');
      return null;
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const engineState = status?.state;
  const installing = status?.install?.installing;

  useEffect(() => {
    if (engineState !== 'installing' && !installing) return;
    const timer = window.setInterval(() => void refresh(), 2000);
    return () => window.clearInterval(timer);
  }, [engineState, installing, refresh]);

  const install = useCallback(async (tier: 'core' | 'all') => {
    setBusy(true);
    setError(null);
    try {
      setStatus(await imageApi.install(tier));
    } catch (err) {
      setError(err instanceof Error ? err.message : '启动安装失败');
    } finally {
      setBusy(false);
    }
  }, []);

  const cancel = useCallback(async () => {
    try {
      setStatus(await imageApi.cancel());
    } catch (err) {
      setError(err instanceof Error ? err.message : '取消失败');
    }
  }, []);

  return { status, error, busy, refresh, install, cancel };
}
