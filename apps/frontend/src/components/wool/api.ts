import { apiFetch } from '../../lib/api';
import type { Company, Dataset, DatasetMeta, Service, Stats } from './types';

/** 静态快照模式下，在前端复算与 Python 后端一致的统计口径。 */
export function computeStats(services: Service[], asOf: string): Stats {
  const groups: Record<string, number> = {};
  const regions: Record<string, number> = {};
  const freeTypes: Record<string, number> = {};
  const platforms: Record<string, number> = {};
  const free = services.filter((s) => s.has_free);
  for (const s of services) {
    groups[s.group] = (groups[s.group] || 0) + 1;
    regions[s.region] = (regions[s.region] || 0) + 1;
    platforms[s.platform] = (platforms[s.platform] || 0) + 1;
    if (s.has_free) freeTypes[s.free_type] = (freeTypes[s.free_type] || 0) + 1;
  }
  return {
    as_of: asOf,
    total: services.length,
    platform_count: Object.keys(platforms).length,
    company_count: new Set(services.map((s) => s.company).filter(Boolean)).size,
    free_count: free.length,
    paid_count: services.filter((s) => !!s.paid_price).length,
    permanent_free_count: free.filter((s) => s.is_permanent).length,
    limited_count: free.filter((s) => s.is_limited).length,
    five_star_count: free.filter((s) => s.wool_score === 5).length,
    high_confidence_count: services.filter((s) => s.confidence === 'high').length,
    groups,
    regions,
    free_types: freeTypes,
    top_platforms: Object.entries(platforms)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 12),
  };
}

export async function loadDataset(signal: AbortSignal): Promise<Dataset> {
  const options = { signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]) };
  try {
    const [list, stats, meta, companyRes] = await Promise.all([
      apiFetch<{ items: Service[] }>('/api/wool/services', options),
      apiFetch<Stats>('/api/wool/stats', options),
      apiFetch<DatasetMeta>('/api/wool/meta', options),
      apiFetch<{ items: Company[] }>('/api/wool/companies', options),
    ]);
    return { services: list.items, companies: companyRes.items, stats, meta, mode: 'api' };
  } catch {
    signal.throwIfAborted();
    const [{ default: services }, { default: meta }, { default: companies }] = await Promise.all([
      import('../../../../backend/app/wool/data/services.json'),
      import('../../../../backend/app/wool/data/dataset_meta.json'),
      import('../../../../backend/app/wool/data/companies.json'),
    ]);
    return { services, companies, stats: computeStats(services, meta.as_of), meta, mode: 'snapshot' };
  }
}
