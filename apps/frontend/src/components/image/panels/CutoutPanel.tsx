import { useState } from 'react';
import { imageApi } from '../../../lib/imageApi';
import { useImageJob } from '../../../hooks/useImageJob';
import { ImageWorkbench } from '../ImageWorkbench';
import { ImgField, ImgSegmented, ImgSwitch } from '../parts';
import type { EngineStatus } from '../types';

type Model = 'u2net' | 'isnet-general-use';
type PreviewBg = 'transparent' | '#ffffff' | '#0f172a' | '#d1fae5' | '#fee2e2';

const BG_OPTIONS: Array<{ value: PreviewBg; label: string; color?: string }> = [
  { value: 'transparent', label: '透明' },
  { value: '#ffffff', label: '白色', color: '#ffffff' },
  { value: '#0f172a', label: '深色', color: '#0f172a' },
  { value: '#d1fae5', label: '浅绿', color: '#d1fae5' },
  { value: '#fee2e2', label: '浅红', color: '#fee2e2' },
];

export function CutoutPanel({ engine }: { engine: EngineStatus | null }) {
  const [file, setFile] = useState<File | null>(null);
  const [model, setModel] = useState<Model>('u2net');
  const [matting, setMatting] = useState(false);
  const [feather, setFeather] = useState(1);
  const [previewBg, setPreviewBg] = useState<PreviewBg>('transparent');
  const job = useImageJob();

  const run = async () => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    form.append('model', model);
    form.append('alpha_matting', String(matting));
    form.append('edge_feather', String(feather));
    await job.run(imageApi.background, form);
  };

  const clear = () => {
    setFile(null);
    job.reset();
  };

  const engineMissing = engine !== null && !engine.features.background;
  const transparent = previewBg === 'transparent';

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
      error={engineMissing ? '抠图引擎未安装，请先安装「抠图与修复组件」' : job.error}
      result={job.result}
      onRun={run}
      runLabel="移除背景"
      runDisabled={engineMissing}
      compareBackground={transparent ? 'checker' : 'plain'}
      afterBgColor={transparent ? undefined : previewBg}
      extraStats={job.result ? [{ label: '模型', value: String(job.result.metrics.model ?? model) }] : []}
      resultFooter={
        job.result ? (
          <div className="img-cutout-footer">
            <span>预览底色</span>
            <div className="img-bg-options">
              {BG_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  title={option.label}
                  className={`${previewBg === option.value ? 'on' : ''}${option.value === 'transparent' ? ' checker' : ''}`}
                  style={option.color ? { backgroundColor: option.color } : undefined}
                  onClick={() => setPreviewBg(option.value)}
                />
              ))}
            </div>
            <small>仅影响预览，下载文件始终为透明 PNG</small>
          </div>
        ) : null
      }
      params={
        <>
          <ImgField label="抠图模型" hint="ISNet 边缘更细">
            <ImgSegmented<Model>
              value={model}
              onChange={setModel}
              options={[
                { value: 'u2net', label: 'U2Net 标准' },
                { value: 'isnet-general-use', label: 'ISNet 精细' },
              ]}
            />
          </ImgField>
          <ImgSwitch checked={matting} onChange={setMatting} label="发丝级边缘" hint="开启后毛发更自然，耗时约增加 2~3 倍" />
          <ImgField label="边缘柔化" hint={`${feather}px`}>
            <input type="range" min={0} max={4} step={0.5} value={feather} onChange={(event) => setFeather(Number(event.target.value))} />
          </ImgField>
          <div className="img-tip-box">首次使用会自动下载模型（约 176MB），之后离线可用。</div>
        </>
      }
    />
  );
}
