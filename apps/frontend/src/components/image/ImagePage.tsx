import { useState } from 'react';
import { useImageEngine } from '../../hooks/useImageEngine';
import { EngineBanner } from './EngineBanner';
import { HistoryPanel } from './HistoryPanel';
import { CompressPanel } from './panels/CompressPanel';
import { CutoutPanel } from './panels/CutoutPanel';
import { WatermarkPanel } from './panels/WatermarkPanel';

type Tab = 'compress' | 'watermark' | 'cutout' | 'history';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'compress', label: '压缩' },
  { id: 'watermark', label: '去水印' },
  { id: 'cutout', label: '抠图' },
  { id: 'history', label: '历史' },
];

const WORK_META: Record<Exclude<Tab, 'history'>, { title: string; desc: string }> = {
  compress: { title: '图片压缩', desc: '在保证观感的前提下压到指定体积，透明背景不会丢。' },
  watermark: { title: '去水印', desc: '识别并移除图片中的水印与多余文字，尽量保留原图细节。' },
  cutout: { title: '抠图', desc: '自动分离主体与背景，输出透明背景 PNG，支持边缘细化。' },
};

export function ImagePage({ onContinueInChat }: { onContinueInChat: () => void }) {
  const [tab, setTab] = useState<Tab>('compress');
  const engine = useImageEngine();

  return (
    <section className="image-page">
      <div className="page-heading">
        <div>
          <h1>图片处理</h1>
          <p>工具箱 · 压缩、去水印、抠图，本地处理不上传云端。</p>
        </div>
      </div>

      <div className="img-tool">
        <div className="img-topbar">
          <div className="img-brand">
            <span className="img-logo">明</span>
            <div>
              <div className="img-brand-t">明图</div>
              <div className="img-brand-s">图片处理 · DeepSeek 插件</div>
            </div>
          </div>

          <div className="img-tabs">
            {TABS.map((item) => (
              <button key={item.id} className={`img-tab${tab === item.id ? ' on' : ''}`} onClick={() => setTab(item.id)}>
                {item.label}
              </button>
            ))}
          </div>

          <button className="img-chat" onClick={onContinueInChat}>
            在对话里继续
          </button>
        </div>

        <EngineBanner
          status={engine.status}
          error={engine.error}
          busy={engine.busy}
          onInstall={(tier) => void engine.install(tier)}
          onCancel={() => void engine.cancel()}
          onRetry={() => void engine.refresh()}
        />

        <div className="img-work">
          {tab === 'history' ? (
            <HistoryPanel />
          ) : (
            <>
              <div className="img-work-head">
                <h3>{WORK_META[tab].title}</h3>
                <p>{WORK_META[tab].desc}</p>
              </div>
              {tab === 'compress' && <CompressPanel engine={engine.status} />}
              {tab === 'watermark' && <WatermarkPanel engine={engine.status} />}
              {tab === 'cutout' && <CutoutPanel engine={engine.status} />}
              <div className="img-foot">图片不会离开本机，24 小时后自动清理，成品请下载另存到图片目录。</div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
