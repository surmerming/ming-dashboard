import { useEffect, useRef, useState } from 'react';
import type { Company, Service, ViewMode } from '../types';
import { CONFIDENCE } from '../utils';
import { ConfidenceBadge, RegionTag, ScoreBadge, Tag } from './atoms';

interface Props {
  company: Company;
  services: Service[];
  view: ViewMode;
  onClose: () => void;
}

type Tab = 'free' | 'paid' | 'all';

export default function CompanyDrawer({ company, services, view, onClose }: Props) {
  const [tab, setTab] = useState<Tab>(view);
  const [expanded, setExpanded] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const allRows = services.filter((service) => service.company_id === company.id);
  const freeRows = allRows.filter((service) => service.has_free);
  const paidRows = allRows.filter((service) => service.paid_price);
  const shown = tab === 'free' ? freeRows : tab === 'paid' ? paidRows : allRows;

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'free', label: '🐑 免费产品', count: freeRows.length },
    { key: 'paid', label: '💳 付费产品', count: paidRows.length },
    { key: 'all', label: '📊 全部产品', count: allRows.length },
  ];

  return (
    <dialog ref={dialogRef} className="drawer-overlay" aria-label="公司详情" onCancel={onClose} onClick={onClose}>
      <aside className="drawer company-drawer" onClick={(event) => event.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <span className="eyebrow">公司维度 · 旗下产品矩阵</span>
            <h2>🏢 {company.name}</h2>
          </div>
          <button className="drawer-close" onClick={onClose} aria-label="关闭公司详情">
            ×
          </button>
        </div>

        <div className="drawer-body">
          <div className="company-drawer-meta">
            <RegionTag region={company.region} />
            {company.aliases && <span className="company-drawer-aliases">{company.aliases}</span>}
          </div>

          <div className="company-drawer-kpis">
            {[
              { label: '旗下产品', value: company.product_count },
              { label: '有免费额度', value: company.free_count, tone: 'free' },
              { label: '有付费价', value: company.paid_count, tone: 'paid' },
              { label: '长期免费', value: company.permanent_free_count },
              { label: '限时窗口', value: company.limited_count },
              { label: '五星羊毛', value: company.five_star_count },
            ].map((kpi) => (
              <div className={`company-drawer-kpi ${kpi.tone || ''}`} key={kpi.label}>
                <span>{kpi.label}</span>
                <strong>{kpi.value}</strong>
              </div>
            ))}
          </div>

          <p className="company-drawer-note">
            同一款产品可能同时有免费额度与付费档位，因此「有免费额度」与「有付费价」可以重叠。 当前主视图：
            <strong>{view === 'free' ? '免费羊毛' : view === 'paid' ? '付费价格' : '全部情报'}</strong>。
          </p>

          <div className="company-tabs" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                className={`company-tab ${tab === t.key ? 'active' : ''} tab-${t.key}`}
                onClick={() => {
                  setTab(t.key);
                  setExpanded(null);
                }}
              >
                {t.label} <span>{t.count}</span>
              </button>
            ))}
          </div>

          <div className="company-product-list">
            {shown.length === 0 && <div className="company-no-product">该分组下没有产品。</div>}
            {shown.map((s) => {
              const open = expanded === s.id;
              const info = CONFIDENCE[s.confidence] || CONFIDENCE.medium;
              return (
                <div className={`company-product ${open ? 'open' : ''}`} key={s.id}>
                  <button className="company-product-head" onClick={() => setExpanded(open ? null : s.id)}>
                    <span className="cp-title">
                      <strong>{s.platform}</strong>
                      <small>{s.service}</small>
                    </span>
                    <span className="cp-meta">
                      <Tag tone={s.has_free ? 'green' : 'neutral'}>{s.free_type}</Tag>
                      {s.is_limited && <Tag tone="orange">⏳ 限时</Tag>}
                      <ScoreBadge score={s.wool_score} />
                      <span className="cp-chevron">{open ? '−' : '+'}</span>
                    </span>
                  </button>
                  <div className="cp-summary">{tab === 'paid' ? `💳 ${s.paid_price || '暂无公开价'}` : `🐑 ${s.free_quota}`}</div>

                  {open && (
                    <div className="cp-detail">
                      <div className="cp-detail-row free">
                        <span>🐑 免费额度</span>
                        <p>{s.free_quota}</p>
                      </div>
                      <div className="cp-detail-row paid">
                        <span>💳 付费价格{s.unit ? `（${s.unit}）` : ''}</span>
                        <p>{s.paid_price || '暂无公开付费价'}</p>
                      </div>
                      <div className="cp-detail-row tips">
                        <span>💡 避坑提示</span>
                        <p>{s.tips || '无额外提示，以官网条款为准'}</p>
                      </div>
                      <div className="cp-detail-foot">
                        <span>
                          {s.category} · {s.group}
                        </span>
                        <ConfidenceBadge value={s.confidence} />
                        <span>
                          {info.label} · {s.as_of}
                        </span>
                        {s.url && (
                          <a href={s.url} target="_blank" rel="noreferrer noopener">
                            🔗 官方页
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {company.site && (
            <a className="primary-link company-site-link" href={company.site} target="_blank" rel="noreferrer noopener">
              🔗 打开 {company.name} 官网
            </a>
          )}
        </div>
      </aside>
    </dialog>
  );
}
