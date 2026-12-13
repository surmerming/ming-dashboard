import type { Company, CompanyMatch, ViewMode } from '../types';
import { GROUP_ICONS, truncate } from '../utils';
import { RegionTag, ScoreBadge, Tag } from './atoms';

interface Props {
  match: CompanyMatch;
  view: ViewMode;
  onOpen: (company: Company) => void;
}

export default function CompanyCard({ match, view, onOpen }: Props) {
  const { company: c, matched } = match;
  const freePct = Math.round((c.free_count / c.product_count) * 100);
  const paidPct = Math.round((c.paid_count / c.product_count) * 100);

  return (
    <article className={`company-card ${view === 'paid' ? 'emphasis-paid' : ''}`}>
      <div className="company-card-top">
        <div className="company-name-wrap">
          <span className="company-icon">🏢</span>
          <div>
            <strong className="company-name">{c.name}</strong>
            <div className="company-sub">
              <RegionTag region={c.region} />
              {c.groups.slice(0, 2).map((g) => (
                <span className="company-group" key={g}>
                  {GROUP_ICONS[g] || '📦'} {g}
                </span>
              ))}
            </div>
          </div>
        </div>
        <ScoreBadge score={c.best_score} />
      </div>

      {c.aliases && <p className="company-aliases">{truncate(c.aliases, 76)}</p>}

      <div className="company-numbers">
        <div className="company-num">
          <span>旗下产品</span>
          <strong>{c.product_count}</strong>
        </div>
        <div className="company-num num-free">
          <span>🐑 有免费额度</span>
          <strong>{c.free_count}</strong>
        </div>
        <div className="company-num num-paid">
          <span>💳 有付费价</span>
          <strong>{c.paid_count}</strong>
        </div>
      </div>

      <div className="company-bars">
        <div className="company-bar-row">
          <span>免费覆盖</span>
          <div className="company-track">
            <div className="company-fill free" style={{ width: `${freePct}%` }} />
          </div>
          <b>{freePct}%</b>
        </div>
        <div className="company-bar-row">
          <span>付费覆盖</span>
          <div className="company-track">
            <div className="company-fill paid" style={{ width: `${paidPct}%` }} />
          </div>
          <b>{paidPct}%</b>
        </div>
      </div>

      <div className="company-tags">
        {c.permanent_free_count > 0 && <Tag tone="green">♾️ 长期免费 {c.permanent_free_count}</Tag>}
        {c.limited_count > 0 && <Tag tone="orange">⏳ 限时 {c.limited_count}</Tag>}
        {c.five_star_count > 0 && <Tag tone="green">⭐ 五星 {c.five_star_count}</Tag>}
        <Tag tone="neutral">平均 {c.avg_score} 分</Tag>
        {matched.length !== c.product_count && <Tag tone="blue">当前命中 {matched.length} 款</Tag>}
      </div>

      {c.top_free_service && (
        <div className="company-highlight">
          <span>🐑 代表羊毛 · {truncate(c.top_free_service, 34)}</span>
          <p>{truncate(c.top_free_quota || '', 92)}</p>
        </div>
      )}

      <div className="company-card-footer">
        {c.site ? (
          <a href={c.site} target="_blank" rel="noreferrer noopener">
            🔗 公司官网
          </a>
        ) : (
          <span className="company-no-site">开源 / 独立项目</span>
        )}
        <button onClick={() => onOpen(c)}>查看旗下产品 →</button>
      </div>
    </article>
  );
}
