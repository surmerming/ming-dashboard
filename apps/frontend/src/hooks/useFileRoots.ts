import { useCallback, useEffect, useState } from 'react';
import { addFileRoot, indexFiles, listFileRoots, removeFileRoot } from '../api/files';
import type { FileRoot, IndexSummary } from '../api/files';

function scopeError(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('409')) return '该目录已在搜索范围中';
  if (message.includes('400')) return '目录不存在或不可访问，请填写有效的绝对路径';
  return '操作失败，请确认后端服务已启动';
}

export function useFileRoots() {
  const [roots, setRoots] = useState<FileRoot[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<IndexSummary | null>(null);

  const load = useCallback(async () => {
    try {
      setRoots(await listFileRoots());
      setError('');
    } catch {
      setError('搜索范围加载失败，请确认后端服务已启动');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = useCallback(
    async (path: string) => {
      setSaving(true);
      setSummary(null);
      try {
        await addFileRoot(path);
        await load();
        setIndexing(true);
        try {
          setSummary(await indexFiles());
        } catch {
          setError('目录已添加，但索引失败，请点击「开始索引」重试');
        } finally {
          setIndexing(false);
        }
        return true;
      } catch (error) {
        setError(scopeError(error));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [load],
  );

  const remove = useCallback(
    async (id: string) => {
      setSaving(true);
      setSummary(null);
      try {
        await removeFileRoot(id);
        await load();
        return true;
      } catch (error) {
        setError(scopeError(error));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [load],
  );

  const index = useCallback(async () => {
    setIndexing(true);
    setError('');
    try {
      const result = await indexFiles();
      setSummary(result);
      return result;
    } catch (error) {
      setError(scopeError(error));
      return null;
    } finally {
      setIndexing(false);
    }
  }, []);

  return { roots, loading, saving, indexing, error, summary, add, remove, index };
}
