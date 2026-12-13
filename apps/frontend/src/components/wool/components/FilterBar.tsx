import type { Dimension, DisplayMode, Filters, ViewMode } from '../types';

interface Props {
  view: ViewMode;
  onView: (view: ViewMode) => void;
  counts: Record<ViewMode, number>;
  dimension: Dimension;
  onDimension: (dimension: Dimension) => void;
  companyCount: number;
  filters: Filters;
  onFilters: (filters: Filters) => void;
  display: DisplayMode;
  onDisplay: (display: DisplayMode) => void;
  onExport: () => void;
  onReset: () => void;
  resultCount: number;
  groups: string[];
  categories: string[];
  freeTypes: string[];
}

const VIEW_TABS: { key: ViewMode; icon: string; label: string; hint: string }[] = [
  { key: 'free', icon: '🐑', label: '免费羊毛', hint: '只看有免费额度的情报' },
  { key: 'paid', icon: '💳', label: '付费价格', hint: '对比订阅与按量单价' },
  { key: 'all', icon: '📊', label: '全部情报', hint: '免费 + 付费完整对照' },
];

const QUICK_CHIPS: { key: Filters['quick']; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'permanent', label: '♾️ 长期免费' },
  { key: 'limited', label: '⏳ 限时窗口' },
  { key: 'top', label: '⭐ 五星羊毛' },
  { key: 'verified', label: '✅ 仅已核实' },
];

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="filter-select">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function FilterBar({
  view,
  onView,
  counts,
  dimension,
  onDimension,
  companyCount,
  filters,
  onFilters,
  display,
  onDisplay,
  onExport,
  onReset,
  resultCount,
  groups,
  categories,
  freeTypes,
}: Props) {
  const update = <K extends keyof Filters>(key: K, value: Filters[K]) => onFilters({ ...filters, [key]: value });

  const withAll = (values: string[]) => [{ value: '', label: '全部' }, ...values.map((value) => ({ value, label: value }))];

  return (
    <section id="wool-library" className="section filter-section">
      <div className="section-heading">
        <div>
          <h2>免费 / 付费，一键切换</h2>
        </div>
      </div>

      <div className="view-switch" role="tablist" aria-label="情报视图切换">
        {VIEW_TABS.map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={view === tab.key}
            className={`view-tab ${view === tab.key ? 'active' : ''} view-${tab.key}`}
            title={tab.hint}
            onClick={() => onView(tab.key)}
          >
            <span className="view-tab-icon">{tab.icon}</span>
            <span className="view-tab-label">{tab.label}</span>
            <span className="view-tab-count">{counts[tab.key]}</span>
          </button>
        ))}
      </div>

      <div className="dimension-bar">
        <span className="dimension-label">浏览维度</span>
        <div className="dimension-toggle" role="tablist" aria-label="浏览维度切换">
          <button
            role="tab"
            aria-selected={dimension === 'service'}
            className={dimension === 'service' ? 'active' : ''}
            onClick={() => onDimension('service')}
          >
            📇 按服务 / 产品 <em>{counts.all}</em>
          </button>
          <button
            role="tab"
            aria-selected={dimension === 'company'}
            className={dimension === 'company' ? 'active' : ''}
            onClick={() => onDimension('company')}
          >
            🏢 按公司 <em>{companyCount}</em>
          </button>
        </div>
        <span className="dimension-hint">
          {dimension === 'company' ? '把同一集团旗下产品聚到一起，对比免费与付费覆盖' : '逐条查看服务 / 模型的免费额度与付费单价'}
        </span>
      </div>

      <div className="filter-panel">
        <div className="quick-chips">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.key}
              className={`quick-chip ${filters.quick === chip.key ? 'active' : ''}`}
              onClick={() => update('quick', chip.key)}
            >
              {chip.label}
            </button>
          ))}
          <span className="quick-divider" />
          <button className="text-button" onClick={onReset}>
            ↺ 重置所有筛选
          </button>
        </div>

        <div className="search-row">
          <div className="search-box">
            <span className="search-icon">🔍</span>
            <input
              type="search"
              value={filters.q}
              placeholder="搜索平台、模型、关键词，如 Gemini / 免费 / TTS / 生图…"
              onChange={(event) => update('q', event.target.value)}
            />
            {filters.q && (
              <button className="clear-search" onClick={() => update('q', '')} aria-label="清空搜索">
                ×
              </button>
            )}
          </div>
        </div>

        <div className="filter-grid">
          <Select label="板块" value={filters.group} options={withAll(groups)} onChange={(v) => update('group', v)} />
          <Select label="地区" value={filters.region} options={withAll(['国内', '海外', '开源'])} onChange={(v) => update('region', v)} />
          <Select label="品类" value={filters.category} options={withAll(categories)} onChange={(v) => update('category', v)} />
          <Select label="免费类型" value={filters.freeType} options={withAll(freeTypes)} onChange={(v) => update('freeType', v)} />
          <Select
            label="置信度"
            value={filters.confidence}
            options={[
              { value: '', label: '全部' },
              { value: 'high', label: '✅ 已核实' },
              { value: 'medium', label: '⚠️ 待复核' },
              { value: 'low', label: '❓ 低置信' },
            ]}
            onChange={(v) => update('confidence', v)}
          />
          <Select
            label="最低羊毛指数"
            value={String(filters.minScore)}
            options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} 星及以上` }))}
            onChange={(v) => update('minScore', Number(v))}
          />
          <Select
            label="排序"
            value={filters.sort}
            options={
              dimension === 'company'
                ? [
                    { value: 'score', label: '免费产品数 ↓' },
                    { value: 'limited', label: '限时产品数 ↓' },
                    { value: 'confidence', label: '平均指数 ↓' },
                    { value: 'platform', label: '公司名称' },
                  ]
                : [
                    { value: 'score', label: '羊毛指数 ↓' },
                    { value: 'limited', label: '限时优先' },
                    { value: 'confidence', label: '置信度优先' },
                    { value: 'platform', label: '平台名称' },
                  ]
            }
            onChange={(v) => update('sort', v as Filters['sort'])}
          />
        </div>

        <div className="result-toolbar">
          <div className="result-count">
            命中 <strong>{resultCount}</strong> {dimension === 'company' ? '家公司' : '条'}
            <span className="result-view-note">
              {view === 'free' ? '（当前仅显示有免费额度）' : view === 'paid' ? '（当前仅显示有付费价格）' : '（免费 + 付费全量）'}
            </span>
          </div>
          <div className="result-actions">
            {dimension === 'service' && (
              <div className="display-toggle">
                <button className={display === 'card' ? 'active' : ''} onClick={() => onDisplay('card')}>
                  ▦ 卡片
                </button>
                <button className={display === 'table' ? 'active' : ''} onClick={() => onDisplay('table')}>
                  ☷ 表格
                </button>
              </div>
            )}
            <button className="export-button" onClick={onExport}>
              ⬇ 导出{dimension === 'company' ? '公司' : '情报'} CSV
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
