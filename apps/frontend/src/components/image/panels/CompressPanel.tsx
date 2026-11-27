import { useState } from 'react';
import { imageApi } from '../../../lib/imageApi';
import { useImageJob } from '../../../hooks/useImageJob';
import { ImageWorkbench } from '../ImageWorkbench';
import { ImgField, ImgSegmented, ImgSwitch } from '../parts';
import type { EngineStatus } from '../types';

type OutFormat = 'auto' | 'jpeg' | 'webp' | 'png';
const PRESETS = [800, 500, 300, 200, 100];

export function CompressPanel({ engine }: { engine: EngineStatus | null }) {
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState(300);
  const [useTarget, setUseTarget] = useState(true);
  const [format, setFormat] = useState<OutFormat>('auto');
  const [maxEdge, setMaxEdge] = useState('');
  const job = useImageJob();

  const run = async () => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    if (useTarget) form.append('target_kb', String(target));
    form.append('format', format);
    if (maxEdge.trim()) form.append('max_edge', maxEdge.trim());
    await job.run(imageApi.compress, form);
  };

  const clear = () => {
    setFile(null);
    job.reset();
  };

  const targetInvalid = useTarget && (target < 5 || target > 20000);
  const engineMissing = engine !== null && !engine.features.compress;
  const stats = job.result
    ? [
        { label: '输出质量', value: String(job.result.metrics.quality ?? '—') },
        { label: '尺寸缩放', value: `${Math.round(Number(job.result.metrics.scale ?? 1) * 100)}%` },
        { label: '编码次数', value: String(job.result.metrics.encodes ?? '—') },
      ]
    : [];

  return (
    <ImageWorkbench
      file={file}
      onPick={(next) => {
        job.reset();
        setFile(next);
      }}
      onClear={clear}
      maxBytes={(engine?.limits.maxUploadMb ?? 30) * 1024 * 1024}
      status={job.status}
      progress={job.progress}
      error={engineMissing ? '压缩组件未安装，请先点击页面顶部的「只装压缩所需」' : job.error}
      result={job.result}
      onRun={run}
      runLabel="开始压缩"
      runDisabled={targetInvalid || engineMissing}
      runDisabledReason={targetInvalid ? '目标体积需在 5KB ~ 20000KB 之间' : undefined}
      extraStats={stats}
      params={
        <>
          <ImgSwitch checked={useTarget} onChange={setUseTarget} label="压缩到指定体积" hint="关闭则只做常规画质优化" />
          {useTarget && (
            <ImgField label="目标大小" hint="KB">
              <div className="img-input-row">
                <input
                  className="img-input"
                  type="number"
                  min={5}
                  max={20000}
                  value={target}
                  onChange={(event) => setTarget(Number(event.target.value))}
                />
                <span>KB</span>
              </div>
              <div className="img-presets">
                {PRESETS.map((preset) => (
                  <button key={preset} type="button" className={target === preset ? 'on' : ''} onClick={() => setTarget(preset)}>
                    {preset}KB
                  </button>
                ))}
              </div>
            </ImgField>
          )}
          <ImgField label="输出格式" hint="auto 自动择优">
            <ImgSegmented<OutFormat>
              value={format}
              onChange={setFormat}
              options={[
                { value: 'auto', label: '自动' },
                { value: 'jpeg', label: 'JPG' },
                { value: 'webp', label: 'WebP' },
                { value: 'png', label: 'PNG' },
              ]}
            />
          </ImgField>
          <ImgField label="最大长边" hint="可选，单位 px">
            <input
              className="img-input"
              type="number"
              min={64}
              placeholder="留空保持原尺寸"
              value={maxEdge}
              onChange={(event) => setMaxEdge(event.target.value)}
            />
          </ImgField>
        </>
      }
    />
  );
}
