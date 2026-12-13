export interface Service {
  id: string;
  platform: string;
  service: string;
  region: '国内' | '海外' | '开源' | string;
  category: string;
  group: string;
  free_quota: string;
  free_type: string;
  has_free: boolean;
  is_permanent: boolean;
  is_limited: boolean;
  paid_price: string | null;
  unit: string;
  wool_score: number;
  tips: string;
  url: string;
  confidence: 'high' | 'medium' | 'low' | string;
  as_of: string;
  source: string;
  source_file: string;
  company: string;
  company_id: string;
}

/** 公司维度聚合画像：一家公司名下产品的免费 / 收费全貌。 */
export interface Company {
  id: string;
  name: string;
  region: string;
  site: string;
  aliases: string;
  product_count: number;
  free_count: number;
  paid_count: number;
  permanent_free_count: number;
  limited_count: number;
  five_star_count: number;
  best_score: number;
  avg_score: number;
  has_free: boolean;
  has_paid: boolean;
  groups: string[];
  top_free_service: string | null;
  top_free_quota: string | null;
  service_ids: string[];
}

/** 公司 + 当前筛选条件下命中的旗下产品。 */
export interface CompanyMatch {
  company: Company;
  matched: Service[];
}

export interface Stats {
  as_of: string;
  total: number;
  platform_count: number;
  company_count: number;
  free_count: number;
  paid_count: number;
  permanent_free_count: number;
  limited_count: number;
  five_star_count: number;
  high_confidence_count: number;
  groups: Record<string, number>;
  regions: Record<string, number>;
  free_types: Record<string, number>;
  top_platforms: [string, number][];
}

export interface Facet {
  value: string;
  count: number;
}

export interface DatasetMeta {
  generated_at: string;
  as_of: string;
  total: number;
  raw_total: number;
  company_count?: number;
  sources: string[];
  groups: string[];
  free_types: string[];
  facets?: Record<string, Facet[]>;
}

export interface Dataset {
  services: Service[];
  companies: Company[];
  stats: Stats;
  meta: DatasetMeta;
  mode: 'api' | 'snapshot';
}

export type ViewMode = 'free' | 'paid' | 'all';
export type DisplayMode = 'card' | 'table';
export type Dimension = 'service' | 'company';
export type SortMode = 'score' | 'platform' | 'confidence' | 'limited';

export interface Filters {
  q: string;
  group: string;
  region: string;
  category: string;
  freeType: string;
  confidence: string;
  minScore: number;
  sort: SortMode;
  quick: 'all' | 'permanent' | 'limited' | 'top' | 'verified';
}
