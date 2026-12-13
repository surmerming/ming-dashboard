import { useEffect, useRef, useState } from 'react';
import type { Service } from '../types';
import { CONFIDENCE, GROUP_ICONS } from '../utils';
import { ConfidenceBadge, RegionTag, ScoreBadge, Tag } from './atoms';

interface Props {
  service: Service;
  onClose: () => void;
}

export default function DetailDrawer({ service, onClose }: Props) {
  const [copied, setCopied] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const info = CONFIDENCE[service.confidence] || CONFIDENCE.medium;

  const copyInfo = async () => {
    const text = [
      `${service.platform} · ${service.service}`,
      `板块/品类：${service.group} / ${service.category}（${service.region}）`,
      `免费类型：${service.free_type}`,
      `免费额度：${service.free_quota}`,
      `付费价格：${service.paid_price || '暂无公开价'}（${service.unit || '—'}）`,
      `羊毛指数：${service.wool_score}/5`,
      `避坑提示：${service.tips}`,
      `官方链接：${service.url}`,
      `核实日期：${service.as_of}｜置信度：${info.label}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <dialog ref={dialogRef} className="drawer-overlay" aria-label="情报详情" onCancel={onClose} onClick={onClose}>
      <aside className="drawer" onClick={(event) => event.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <span className="eyebrow">情报详情</span>
            <h2>{service.platform}</h2>
          </div>
          <button className="drawer-close" onClick={onClose} aria-label="关闭详情">
            ×
          </button>
        </div>

        <div className="drawer-body">
          <div className="drawer-title-row">
            <h3>{service.service}</h3>
            <ScoreBadge score={service.wool_score} />
          </div>

          <div className="card-tags drawer-tags">
            <RegionTag region={service.region} />
            <Tag tone="blue">
              {GROUP_ICONS[service.group] || '📦'} {service.group}
            </Tag>
            <Tag tone="neutral">{service.category}</Tag>
            <ConfidenceBadge value={service.confidence} />
          </div>

          <div className="detail-section free-detail">
            <div className="detail-section-title">
              <span>🐑 免费情报</span>
              <div>
                <Tag tone={service.has_free ? 'green' : 'neutral'}>{service.free_type}</Tag>
                {service.is_permanent && <Tag tone="green">♾️ 长期</Tag>}
                {service.is_limited && <Tag tone="orange">⏳ 会过期</Tag>}
              </div>
            </div>
            <p>{service.free_quota}</p>
          </div>

          <div className="detail-section paid-detail">
            <div className="detail-section-title">
              <span>💳 付费情报</span>
              <span className="detail-unit">{service.unit || '未标注计价单位'}</span>
            </div>
            <p>{service.paid_price || '暂无公开付费价，可能为纯免费产品或价格未公示。'}</p>
          </div>

          <div className="detail-section tips-detail">
            <div className="detail-section-title">
              <span>💡 薅羊毛要点与坑</span>
            </div>
            <p>{service.tips || '暂无额外提示，请以官方页面条款为准。'}</p>
          </div>

          <div className="detail-meta">
            <div>
              <span>核实日期</span>
              <strong>{service.as_of}</strong>
            </div>
            <div>
              <span>信息置信度</span>
              <strong>
                {info.icon} {info.label}
              </strong>
            </div>
            <div>
              <span>情报来源</span>
              <strong>{service.source}</strong>
            </div>
            <div>
              <span>羊毛指数</span>
              <strong>{service.wool_score} / 5</strong>
            </div>
          </div>

          <div className="drawer-actions">
            {service.url && (
              <a className="primary-link" href={service.url} target="_blank" rel="noreferrer noopener">
                🔗 打开官方定价页
              </a>
            )}
            <button className="secondary-button" onClick={copyInfo}>
              {copied ? '✅ 已复制' : '📋 复制这条情报'}
            </button>
          </div>

          <p className="drawer-disclaimer">
            ⚠️ 价格与免费政策变动极快，本条为 {service.as_of} 的检索快照，{info.label === '已核实' ? '已核对官方页面，' : '来自多方整理，'}
            实际以官网控制台与结算页为准；免费层常见「不可商用、带水印、需绑卡、数据用于训练」等限制。
          </p>
        </div>
      </aside>
    </dialog>
  );
}
