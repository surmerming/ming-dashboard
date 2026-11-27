import { useRef, useState } from 'react';
import { imageApi } from '../../../lib/imageApi';
import { useImageJob } from '../../../hooks/useImageJob';
import { BrushMask, type BrushMaskHandle } from '../BrushMask';
import { ImageWorkbench } from '../ImageWorkbench';
import { ImgField, ImgSegmented } from '../parts';
import type { EngineStatus } from '../types';

type Mode = 'fast' | 'hq';

export function WatermarkPanel({ engine }: { engine: EngineStatus | null }) {
  const [file, setFile] = useState<File | null>(null);
  const [dilate, setDilate] = useState(3);
  const [feather, setFeather] = useState(2);
  const [mode, setMode] = useState<Mode>('fast');
  const [localError, setLocalError] = useState<string | null>(null);
  const maskRef = useRef<BrushMaskHandle>(null);
  const cachedMask = useRef<Blob | null>(null);
  const job = useImageJob();

  const run = async () => {
    if (!file) return;
    setLocalError(null);
    const exported = maskRef.current ? await maskRef.current.exportMask() : null;
    const mask = exported ?? cachedMask.current;
    if (!mask) {
      setLocalError('请先在图片上用画笔涂满要去除的水印区域');
      return;
    }
    cachedMask.current = mask;
    const form = new FormData();
    form.append('file', file);
    form.append('mask', mask, 'mask.png');
    form.append('dilate', String(dilate));
    form.append('feather', String(feather));
    form.append('mode', mode);
    await job.run(imageApi.watermark, form);
  };

  const clear = () => {
    setFile(null);
    cachedMask.current = null;
    setLocalError(null);
    job.reset();
  };

  const engineMissing = engine !== null && !engine.features.watermark;
  const stats = job.result
    ? [
        { label: '修复引擎', value: String(job.result.metrics.engine ?? 'lama') },
        { label: '处理尺寸', value: String(job.result.metrics.work_size ?? '—') },
      ]
    : [];

  return (
    <ImageWorkbench
      file={file}
      onPick={(next) => {
        job.reset();
        cachedMask.current = null;
        setLocalError(null);
        setFile(next);
      }}
      onClear={clear}
      maxBytes={(engine?.limits.maxUploadMb ?? 30) * 1024 * 1024}
      status={job.status}
      progress={job.progress}
      error={localError ?? (engineMissing ? '去水印组件未安装，请先安装「抠图与修复组件」' : job.error)}
      result={job.result}
      onRun={run}
      runLabel="移除水印"
      runDisabled={engineMissing}
      renderEditor={(url) => <BrushMask ref={maskRef} src={url} />}
      extraStats={stats}
      params={
        <>
          <ImgField label="遮罩扩张" hint={`${dilate}px`}>
            <input type="range" min={0} max={8} value={dilate} onChange={(event) => setDilate(Number(event.target.value))} />
            <p className="img-tip">从涂抹边缘向外扩张一点，避免水印描边残留</p>
          </ImgField>
          <ImgField label="边缘羽化" hint={`${feather}px`}>
            <input type="range" min={0} max={4} step={0.5} value={feather} onChange={(event) => setFeather(Number(event.target.value))} />
          </ImgField>
          <ImgField label="修复质量" hint="高清模式更慢">
            <ImgSegmented<Mode>
              value={mode}
              onChange={setMode}
              options={[
                { value: 'fast', label: '标准' },
                { value: 'hq', label: '高清' },
              ]}
            />
          </ImgField>
          <div className="img-alert warn">大图默认缩小后修复再贴回，只有涂抹区域会被改动。</div>
        </>
      }
    />
  );
}
