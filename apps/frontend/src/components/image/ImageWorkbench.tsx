import { useEffect, useState, type ReactNode } from 'react';
import type { JobStatus } from '../../hooks/useImageJob';
import type { TaskResult } from './types';
import { ImageCompare } from './ImageCompare';
import { ImageDropzone } from './ImageDropzone';
import { formatBytes, formatPercent } from './format';

type Props = {
  file: File | null;
  onPick: (file: File) => void;
  onClear: () => void;
  maxBytes: number;
  status: JobStatus;
  progress: number;
  error: string | null;
  result: TaskResult | null;
  params: ReactNode;
  onRun: () => void;
  runLabel: string;
  runDisabled?: boolean;
  runDisabledReason?: string;
  renderEditor?: (originalUrl: string) => ReactNode;
  compareBackground?: 'plain' | 'checker';
  afterBgColor?: string;
  resultFooter?: ReactNode;
  extraStats?: Array<{ label: string; value: string }>;
};

export function ImageWorkbench({
  file,
  onPick,
  onClear,
  maxBytes,
  status,
  progress,
  error,
  result,
  params,
  onRun,
  runLabel,
  runDisabled,
  runDisabledReason,
  renderEditor,
  compareBackground = 'plain',
  afterBgColor,
  resultFooter,
  extraStats = [],
}: Props) {
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setOriginalUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setOriginalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const busy = status === 'uploading' || status === 'processing';

  if (!file || !originalUrl) {
    return <ImageDropzone onPick={onPick} maxBytes={maxBytes} disabled={busy} />;
  }

  return (
    <div className="img-workbench">
      <div className="img-preview-card">
        <div className="img-preview-head">
          <strong title={file.name}>{file.name}</strong>
          <span>{formatBytes(file.size)}</span>
          <button type="button" onClick={onClear} disabled={busy}>
            换一张 ↺
          </button>
        </div>

        {result ? (
          <ImageCompare
            before={originalUrl}
            after={result.result.url}
            afterBackground={compareBackground}
            afterBgColor={afterBgColor}
            afterLabel="处理后"
          />
        ) : (
          <div className="img-preview-stage">
            {renderEditor ? renderEditor(originalUrl) : <img src={originalUrl} alt={file.name} draggable={false} />}
          </div>
        )}

        {busy && !result && (
          <div className="img-busy">
            <span className="img-spinner" />
            <b>{status === 'uploading' ? `上传中 ${Math.round(progress * 100)}%` : '正在处理，请稍候…'}</b>
            <div className="img-progress">
              <span style={{ width: `${status === 'processing' ? 92 : Math.round(progress * 100)}%` }} />
            </div>
          </div>
        )}

        {resultFooter}
      </div>

      <aside className="img-side">
        <div className="img-params">
          <div className="img-side-title">{result ? '处理结果' : '参数设置'}</div>

          {result ? (
            <ResultView result={result} extraStats={extraStats} busy={busy} onRerun={onRun} onAnother={onClear} />
          ) : (
            <>
              {params}
              <button className="img-run" type="button" onClick={onRun} disabled={busy || runDisabled}>
                {busy ? '处理中…' : runLabel}
              </button>
              {runDisabled && runDisabledReason && <p className="img-run-hint">{runDisabledReason}</p>}
            </>
          )}
        </div>

        {error && <div className="img-alert error">{error}</div>}
        {result?.warnings.map((warning) => (
          <div className="img-alert warn" key={warning}>
            {warning}
          </div>
        ))}
      </aside>
    </div>
  );
}

function ResultView({
  result,
  extraStats,
  busy,
  onRerun,
  onAnother,
}: {
  result: TaskResult;
  extraStats: Array<{ label: string; value: string }>;
  busy: boolean;
  onRerun: () => void;
  onAnother: () => void;
}) {
  const saved = result.original.bytes - result.result.bytes;
  const ratio = result.original.bytes > 0 ? saved / result.original.bytes : 0;

  return (
    <div className="img-result">
      <div className="img-result-summary">
        <div className="img-result-size">
          <b>{formatBytes(result.result.bytes)}</b>
          {saved > 0 && (
            <span>
              原 {formatBytes(result.original.bytes)} · 减少 {formatPercent(ratio)}
            </span>
          )}
        </div>
        <div className="img-result-meta">
          {result.result.width}×{result.result.height} · {result.result.format.toUpperCase()}
          {result.result.hasAlpha ? ' · 含透明通道' : ''}
        </div>
      </div>

      {extraStats.length > 0 && (
        <div className="img-stats">
          {extraStats.map((stat) => (
            <div className="img-stat" key={stat.label}>
              <span>{stat.label}</span>
              <b>{stat.value}</b>
            </div>
          ))}
        </div>
      )}

      <div className="img-result-actions">
        <a className="img-download" href={result.result.downloadUrl} download={result.result.name}>
          下载结果
        </a>
        <button className="img-secondary" type="button" onClick={onRerun} disabled={busy}>
          重新处理
        </button>
      </div>
      <button className="img-ghost" type="button" onClick={onAnother}>
        换一张图片
      </button>
      <p className="img-elapsed">耗时 {Math.round(result.elapsedMs)} ms</p>
    </div>
  );
}
