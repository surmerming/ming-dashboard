import { useEffect, useMemo, useRef, useState } from 'react';
import { loadDataset } from './api';
import CompanyCard from './components/CompanyCard';
import CompanyDrawer from './components/CompanyDrawer';
import DetailDrawer from './components/DetailDrawer';
import FilterBar from './components/FilterBar';
import Footer from './components/Footer';
import ServiceCard from './components/ServiceCard';
import ServiceTable from './components/ServiceTable';
import Summary from './components/Summary';
import WoolRanking from './components/WoolRanking';
import type { Company, Dataset, Dimension, DisplayMode, Filters, Service, ViewMode } from './types';
import { countByView, downloadCompaniesCsv, downloadCsv, filterCompanies, filterServices } from './utils';

const EMPTY_SERVICES: Service[] = [];
const EMPTY_COMPANIES: Company[] = [];

const DEFAULT_FILTERS: Filters = {
  q: '',
  group: '',
  region: '',
  category: '',
  freeType: '',
  confidence: '',
  minScore: 1,
  sort: 'score',
  quick: 'all',
};

function uniqueValues(services: Service[], key: keyof Service): string[] {
  return [...new Set(services.map((s) => String(s[key] || '')))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-CN'));
}

export default function WoolPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<ViewMode>('free');
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [display, setDisplay] = useState<DisplayMode>('card');
  const [dimension, setDimension] = useState<Dimension>('service');
  const [selected, setSelected] = useState<Service | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadDataset(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setDataset(data);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message || '数据加载失败');
      });
    return () => controller.abort();
  }, []);

  const services = dataset?.services ?? EMPTY_SERVICES;
  const counts = useMemo(
    () => ({
      free: countByView(services, 'free'),
      paid: countByView(services, 'paid'),
      all: countByView(services, 'all'),
    }),
    [services],
  );
  const filtered = useMemo(() => filterServices(services, view, filters), [services, view, filters]);
  const companies = dataset?.companies ?? EMPTY_COMPANIES;
  const filteredCompanies = useMemo(() => filterCompanies(companies, services, view, filters), [companies, services, view, filters]);
  const resultCount = dimension === 'company' ? filteredCompanies.length : filtered.length;
  const groups = useMemo(() => uniqueValues(services, 'group'), [services]);
  const categories = useMemo(() => uniqueValues(services, 'category'), [services]);
  const freeTypes = useMemo(() => uniqueValues(services, 'free_type'), [services]);

  const openService = (service: Service) => {
    setSelectedCompany(null);
    setSelected(service);
  };
  const openCompany = (company: Company) => {
    setSelected(null);
    setSelectedCompany(company);
  };

  const handleExport = () => {
    if (!dataset) return;
    if (dimension === 'company') {
      downloadCompaniesCsv(filteredCompanies, `wool-companies-${view}-${dataset.stats.as_of}.csv`);
    } else {
      downloadCsv(filtered, `wool-intel-${view}-${dataset.stats.as_of}.csv`);
    }
  };

  const jumpTo = (id: string) => {
    pageRef.current?.querySelector(`#${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToLimited = () => {
    setView('free');
    setFilters({ ...DEFAULT_FILTERS, quick: 'limited', sort: 'limited' });
    jumpTo('wool-library');
  };

  return (
    <div className="wool-page" ref={pageRef}>
      <header className="page-heading">
        <div>
          <h1>羊毛情报</h1>
          <p>查找 AI 服务的免费额度、限时活动和付费价格。</p>
        </div>
        {dataset && <span className="data-status">{dataset.mode === 'api' ? '后端数据' : '内置快照'}</span>}
      </header>

      {dataset && (
        <nav className="section-nav" aria-label="羊毛情报导航">
          <button className="btn ghost sm" onClick={() => jumpTo('wool-overview')}>
            情报概览
          </button>
          <button className="btn ghost sm" onClick={() => jumpTo('wool-ranking')}>
            羊毛榜单
          </button>
          <button className="btn primary sm" onClick={() => jumpTo('wool-library')}>
            检索情报
          </button>
        </nav>
      )}

      {!dataset && !error && (
        <div className="loading-state" role="status">
          <div className="spinner" />
          <p>正在加载羊毛情报库…</p>
        </div>
      )}

      {error && (
        <div className="error-state" role="alert">
          <strong>⚠️ 数据加载失败</strong>
          <p>{error}</p>
        </div>
      )}

      {dataset && (
        <>
          <button className="alert-banner" onClick={jumpToLimited}>
            查看 {dataset.stats.limited_count} 条限时 / 会过期额度 →
          </button>

          <Summary stats={dataset.stats} />
          <WoolRanking services={services} onSelect={openService} />

          <FilterBar
            view={view}
            onView={setView}
            counts={counts}
            dimension={dimension}
            onDimension={setDimension}
            companyCount={dataset.stats.company_count}
            filters={filters}
            onFilters={setFilters}
            display={display}
            onDisplay={setDisplay}
            onExport={handleExport}
            onReset={() => setFilters(DEFAULT_FILTERS)}
            resultCount={resultCount}
            groups={groups}
            categories={categories}
            freeTypes={freeTypes}
          />

          <section className="section results-section">
            {resultCount === 0 ? (
              <div className="empty-state">
                <span>🔍</span>
                <h3>没有匹配的{dimension === 'company' ? '公司' : '情报'}</h3>
                <p>试着放宽筛选条件，或点击「重置所有筛选」。</p>
                <button onClick={() => setFilters(DEFAULT_FILTERS)}>↺ 重置筛选</button>
              </div>
            ) : dimension === 'company' ? (
              <div className="company-grid">
                {filteredCompanies.map((match) => (
                  <CompanyCard key={match.company.id} match={match} view={view} onOpen={openCompany} />
                ))}
              </div>
            ) : display === 'card' ? (
              <div className="card-grid">
                {filtered.map((service) => (
                  <ServiceCard key={service.id} service={service} view={view} onSelect={openService} />
                ))}
              </div>
            ) : (
              <ServiceTable services={filtered} view={view} onSelect={openService} />
            )}
            <div className="results-footnote">
              显示 {resultCount} {dimension === 'company' ? '家公司' : '条'} /{' '}
              {dimension === 'company' ? dataset.stats.company_count : dataset.stats.total} {dimension === 'company' ? '家公司' : '条'} ·
              数据截至 {dataset.stats.as_of} · 价格以官网为准
            </div>
          </section>
        </>
      )}

      {dataset && <Footer meta={dataset.meta} />}
      {selectedCompany && (
        <CompanyDrawer
          key={selectedCompany.id}
          company={selectedCompany}
          services={services}
          view={view}
          onClose={() => setSelectedCompany(null)}
        />
      )}
      {selected && <DetailDrawer key={selected.id} service={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
