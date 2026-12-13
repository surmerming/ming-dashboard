import type { Service, ViewMode } from '../types';
import { truncate } from '../utils';
import { ConfidenceBadge, RegionTag, ScoreBadge, Tag } from './atoms';

interface Props {
  service: Service;
  view: ViewMode;
  onSelect: (service: Service) => void;
}

export default function ServiceCard({ service, view, onSelect }: Props) {
  const paidFirst = view === 'paid';

  return (
    <article className={`service-card ${service.is_limited ? 'is-limited' : ''}`}>
      <div className="card-top">
        <div className="card-platform-wrap">
          <strong className="card-platform">{service.platform}</strong>
          <RegionTag region={service.region} />
        </div>
        <ScoreBadge score={service.wool_score} />
      </div>

      <h3 className="card-service">{service.service}</h3>

      <div className="card-tags">
        <Tag tone="blue">{service.category}</Tag>
        <Tag tone={service.has_free ? 'green' : 'neutral'}>{service.free_type}</Tag>
        {service.is_permanent && <Tag tone="green">♾️ 长期免费</Tag>}
        {service.is_limited && <Tag tone="orange">⏳ 限时 / 会过期</Tag>}
      </div>

      <div className={`card-block ${paidFirst ? 'block-paid' : 'block-free'} primary-block`}>
        <span className="block-label">{paidFirst ? '💳 付费价格' : '🐑 免费额度'}</span>
        <p>{paidFirst ? service.paid_price || '暂无公开付费价' : service.free_quota}</p>
      </div>

      <div className={`card-block ${paidFirst ? 'block-free' : 'block-paid'} secondary-block`}>
        <span className="block-label">{paidFirst ? '🐑 免费额度' : '💳 付费价格'}</span>
        <p>{paidFirst ? service.free_quota : service.paid_price || '暂无公开付费价'}</p>
        {!!service.unit && <span className="unit-hint">计价单位：{service.unit}</span>}
      </div>

      {!!service.tips && (
        <div className="card-tips">
          <span>💡 避坑提示</span>
          <p>{truncate(service.tips, 108)}</p>
        </div>
      )}

      <div className="card-footer">
        <ConfidenceBadge value={service.confidence} />
        <div className="card-actions">
          {service.url && (
            <a href={service.url} target="_blank" rel="noreferrer noopener" title="打开官方定价页">
              🔗 官网
            </a>
          )}
          <button onClick={() => onSelect(service)}>查看详情 →</button>
        </div>
      </div>
    </article>
  );
}
