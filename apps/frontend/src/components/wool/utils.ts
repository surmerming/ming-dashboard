import type { Company, CompanyMatch, Filters, Service, SortMode, ViewMode } from './types';

export const GROUP_ICONS: Record<string, string> = {
  文本与大模型: '🧠',
  图像与视觉: '🎨',
  音视频与语音: '🎬',
  'Agent 与编程': '🤖',
  平台与基础设施: '🧩',
};

export const CONFIDENCE: Record<string, { label: string; icon: string; className: string }> = {
  high: { label: '已核实', icon: '✅', className: 'conf-high' },
  medium: { label: '待复核', icon: '⚠️', className: 'conf-medium' },
  low: { label: '低置信', icon: '❓', className: 'conf-low' },
};

export const VIEW_LABELS: Record<ViewMode, string> = {
  free: '免费羊毛',
  paid: '付费价格',
  all: '全部情报',
};

export function matchesView(s: Service, view: ViewMode): boolean {
  if (view === 'free') return s.has_free;
  if (view === 'paid') return !!s.paid_price;
  return true;
}

export function filterServices(services: Service[], view: ViewMode, filters: Filters): Service[] {
  const q = filters.q.trim().toLowerCase();
  return sortServices(
    services.filter((s) => {
      if (!matchesView(s, view)) return false;
      if (filters.group && s.group !== filters.group) return false;
      if (filters.region && s.region !== filters.region) return false;
      if (filters.category && s.category !== filters.category) return false;
      if (filters.freeType && s.free_type !== filters.freeType) return false;
      if (filters.confidence && s.confidence !== filters.confidence) return false;
      if (s.wool_score < filters.minScore) return false;
      if (filters.quick === 'permanent' && !(s.has_free && s.is_permanent)) return false;
      if (filters.quick === 'limited' && !(s.has_free && s.is_limited)) return false;
      if (filters.quick === 'top' && s.wool_score !== 5) return false;
      if (filters.quick === 'verified' && s.confidence !== 'high') return false;
      if (q) {
        const haystack = [s.platform, s.service, s.tips, s.free_quota, s.paid_price || '', s.category, s.group].join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    }),
    filters.sort,
  );
}

export function sortServices(rows: Service[], sort: SortMode): Service[] {
  const rank: Record<string, number> = { high: 3, medium: 2, low: 1 };
  return [...rows].sort((a, b) => {
    if (sort === 'platform') {
      return a.platform.localeCompare(b.platform, 'zh-CN') || b.wool_score - a.wool_score || a.service.localeCompare(b.service, 'zh-CN');
    }
    if (sort === 'confidence') {
      return (
        (rank[b.confidence] || 0) - (rank[a.confidence] || 0) ||
        b.wool_score - a.wool_score ||
        a.platform.localeCompare(b.platform, 'zh-CN')
      );
    }
    if (sort === 'limited') {
      return (
        Number(a.is_limited === false) - Number(b.is_limited === false) ||
        b.wool_score - a.wool_score ||
        a.platform.localeCompare(b.platform, 'zh-CN')
      );
    }
    return b.wool_score - a.wool_score || a.group.localeCompare(b.group, 'zh-CN') || a.platform.localeCompare(b.platform, 'zh-CN');
  });
}

export function countByView(services: Service[], view: ViewMode): number {
  return services.reduce((sum, s) => sum + (matchesView(s, view) ? 1 : 0), 0);
}

export function scoreDots(score: number): string {
  return '●'.repeat(score) + '○'.repeat(5 - score);
}

export function truncate(text: string, max = 96): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** 纯前端降级时的 CSV 导出（在线模式走后端的 /api/export.csv）。 */
export function downloadCsv(services: Service[], filename: string): void {
  const columns: [keyof Service, string][] = [
    ['platform', '平台'],
    ['service', '服务/模型'],
    ['group', '板块'],
    ['category', '品类'],
    ['region', '地区'],
    ['free_type', '免费类型'],
    ['free_quota', '免费额度'],
    ['paid_price', '付费价格'],
    ['unit', '计费单位'],
    ['wool_score', '羊毛指数'],
    ['confidence', '置信度'],
    ['tips', '薅羊毛要点'],
    ['url', '官方链接'],
    ['as_of', '核实日期'],
  ];
  const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const lines = [
    columns.map(([, label]) => escape(label)).join(','),
    ...services.map((s) => columns.map(([key]) => escape(s[key])).join(',')),
  ];
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** 公司视图：先用服务级条件筛出命中产品，再按公司聚合；公司名/别名/产品名都可被搜索命中。 */
export function filterCompanies(companies: Company[], services: Service[], view: ViewMode, filters: Filters): CompanyMatch[] {
  const matchedServices = filterServices(services, view, { ...filters, q: '' });
  const byCompany = new Map<string, Service[]>();
  for (const s of matchedServices) {
    const key = s.company_id || s.company;
    const bucket = byCompany.get(key) || [];
    bucket.push(s);
    byCompany.set(key, bucket);
  }

  const keyword = filters.q.trim().toLowerCase();
  const rows: CompanyMatch[] = [];
  for (const company of companies) {
    const matched = byCompany.get(company.id) || [];
    if (!matched.length) continue;
    if (keyword) {
      const haystack = [company.name, company.aliases, ...matched.map((s) => `${s.platform} ${s.service} ${s.free_quota} ${s.category}`)]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(keyword)) continue;
    }
    rows.push({ company, matched });
  }

  return rows.sort((a, b) => {
    const x = a.company;
    const y = b.company;
    if (filters.sort === 'platform') return x.name.localeCompare(y.name, 'zh-CN');
    if (filters.sort === 'limited') {
      return y.limited_count - x.limited_count || y.free_count - x.free_count;
    }
    if (filters.sort === 'confidence') {
      return y.avg_score - x.avg_score || y.free_count - x.free_count;
    }
    return y.free_count - x.free_count || y.product_count - x.product_count || x.name.localeCompare(y.name, 'zh-CN');
  });
}

/** 导出当前筛选的公司及其命中产品数量。 */
export function downloadCompaniesCsv(rows: CompanyMatch[], filename: string): void {
  const header = [
    '公司',
    '地区',
    '旗下品牌',
    '产品数',
    '有免费额度',
    '有付费价',
    '长期免费',
    '限时',
    '五星羊毛',
    '平均指数',
    '当前命中产品',
    '代表免费产品',
    '官网',
  ];
  const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const lines = [
    header.map(escape).join(','),
    ...rows.map(({ company: c, matched }) =>
      [
        c.name,
        c.region,
        c.aliases,
        c.product_count,
        c.free_count,
        c.paid_count,
        c.permanent_free_count,
        c.limited_count,
        c.five_star_count,
        c.avg_score,
        matched.length,
        c.top_free_service || '',
        c.site,
      ]
        .map(escape)
        .join(','),
    ),
  ];
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
