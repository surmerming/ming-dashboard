import { useCallback, useEffect, useState } from 'react';
import { imageApi } from '../../lib/imageApi';
import type { HistoryItem } from './types';
import { formatBytes, formatDuration, formatTime } from './format';

const KIND_LABEL: Record<string, string> = {
  compress: '压缩',
  watermark: '去水印',
  background: '抠图',
};

export function HistoryPanel() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await imageApi.history());
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (taskId: string) => {
    try {
      await imageApi.deleteTask(taskId);
      setItems((previous) => previous.filter((item) => item.taskId !== taskId));
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  };

  return (
    <div className="img-history">
      <div className="img-history-head">
        <div>
          <h3>处理历史</h3>
          <p>最近的处理记录，保留 24 小时后自动清理。</p>
        </div>
        <button className="img-engine-ghost" type="button" onClick={() => void load()} disabled={loading}>
          刷新
        </button>
      </div>

      {loading && <div className="img-history-loading">正在加载…</div>}
      {error && <div className="img-alert error">{error}</div>}

      {!loading && !error && items.length === 0 && <div className="img-empty">暂无处理记录 · 处理后的图片会在这里保留</div>}

      {!loading && items.length > 0 && (
        <div className="img-history-grid">
          {items.map((item) => (
            <div className="img-history-card" key={item.taskId}>
              <a className="img-history-thumb checker" href={item.result.url} target="_blank" rel="noreferrer">
                <img src={item.result.url} alt={item.fileName} />
              </a>
              <div className="img-history-body">
                <div className="img-history-title">
                  <span>{KIND_LABEL[item.kind] ?? item.kind}</span>
                  <b title={item.fileName}>{item.fileName}</b>
                </div>
                <div className="img-history-meta">
                  <span>
                    {formatBytes(item.original.bytes)} → {formatBytes(item.result.bytes)}
                  </span>
                  <span>{formatTime(item.createdAt)}</span>
                </div>
                <div className="img-history-actions">
                  <a href={`${item.result.url}?download=1`} download>
                    下载
                  </a>
                  <i>·</i>
                  <span>{formatDuration(item.elapsedMs)}</span>
                  <button type="button" onClick={() => void remove(item.taskId)}>
                    删除
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
