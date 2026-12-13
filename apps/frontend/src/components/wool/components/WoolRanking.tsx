import type { Service } from '../types';
import { truncate } from '../utils';
import { ScoreBadge, Tag } from './atoms';

interface Props {
  services: Service[];
  onSelect: (service: Service) => void;
}

export default function WoolRanking({ services, onSelect }: Props) {
  const top = services
    .filter((s) => s.has_free && s.wool_score === 5)
    .sort(
      (a, b) =>
        Number(b.is_permanent) - Number(a.is_permanent) || Number(a.is_limited) - Number(b.is_limited) || b.tips.length - a.tips.length,
    )
    .slice(0, 8);

  return (
    <section id="wool-ranking" className="section ranking-section">
      <div className="section-heading">
        <div>
          <h2>时间有限，先薅这 8 个</h2>
        </div>
        <span className="section-note">按「长期免费优先 → 非限时优先」排序</span>
      </div>

      <div className="ranking-grid">
        {top.map((service, index) => (
          <button className="rank-item" key={service.id} onClick={() => onSelect(service)}>
            <span className={`rank-no rank-no-${index + 1}`}>{String(index + 1).padStart(2, '0')}</span>
            <span className="rank-main">
              <span className="rank-title">
                <strong>{service.platform}</strong>
                <span className="rank-service">{truncate(service.service, 42)}</span>
              </span>
              <span className="rank-quota">{truncate(service.free_quota, 62)}</span>
              <span className="rank-meta">
                <Tag tone={service.is_limited ? 'orange' : 'green'}>{service.is_limited ? '⏳ 限时' : '♾️ 长期'}</Tag>
                <Tag tone="neutral">{service.free_type}</Tag>
                <ScoreBadge score={service.wool_score} />
              </span>
            </span>
            <span className="rank-arrow">→</span>
          </button>
        ))}
      </div>
    </section>
  );
}
