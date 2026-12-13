import type { Stats } from '../types';
import { GROUP_ICONS } from '../utils';

interface Props {
  stats: Stats;
}

export default function Summary({ stats }: Props) {
  const kpis = [
    { label: '情报条目', value: stats.total },
    { label: '覆盖公司', value: stats.company_count },
    { label: '有免费额度', value: stats.free_count },
    { label: '长期免费', value: stats.permanent_free_count },
    { label: '限时额度', value: stats.limited_count },
    { label: '有付费价格', value: stats.paid_count },
  ];

  const groupRows = Object.entries(stats.groups).sort((a, b) => b[1] - a[1]);
  const maxGroup = Math.max(...groupRows.map(([, n]) => n), 1);

  return (
    <section id="wool-overview" className="section summary-section">
      <div className="section-heading">
        <div>
          <h2>情报概览</h2>
        </div>
        <span className="updated-pill">数据截至 {stats.as_of}</span>
      </div>

      <div className="kpi-grid">
        {kpis.map((kpi) => (
          <div className="kpi-card" key={kpi.label}>
            <span className="kpi-label">{kpi.label}</span>
            <strong className="kpi-value">{kpi.value}</strong>
          </div>
        ))}
      </div>

      <div className="distribution-panel">
        <div className="panel-title">板块分布</div>
        <div className="dist-bars">
          {groupRows.map(([group, count]) => (
            <div className="dist-row" key={group}>
              <span className="dist-label">
                {GROUP_ICONS[group] || '📦'} {group}
              </span>
              <div className="dist-track">
                <div className="dist-fill" style={{ width: `${(count / maxGroup) * 100}%` }} />
              </div>
              <span className="dist-count">{count}</span>
            </div>
          ))}
        </div>
        <div className="panel-title">地区构成</div>
        <div className="region-chips">
          {Object.entries(stats.regions).map(([region, count]) => (
            <span className="region-chip" key={region}>
              {region} <strong>{count}</strong>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
