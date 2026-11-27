export type JobKind = 'compress' | 'watermark' | 'background';

export interface FileMeta {
  url: string;
  bytes: number;
  width: number;
  height: number;
  format: string;
}

export interface ResultMeta extends FileMeta {
  downloadUrl: string;
  hasAlpha: boolean;
  name: string;
}

export interface TaskResult {
  taskId: string;
  kind: JobKind;
  original: FileMeta;
  result: ResultMeta;
  metrics: Record<string, string | number>;
  warnings: string[];
  elapsedMs: number;
}

export interface HistoryItem {
  taskId: string;
  kind: JobKind;
  createdAt: string;
  fileName: string;
  original: FileMeta;
  result: FileMeta;
  elapsedMs: number;
}

export type EngineState = 'absent' | 'installing' | 'ready' | 'degraded' | 'failed';

export interface EngineStatus {
  state: EngineState;
  core: boolean;
  ml: boolean;
  features: { compress: boolean; watermark: boolean; background: boolean };
  engines: { inpaint: string; background: string };
  models: Record<string, boolean>;
  install: {
    core: string;
    ml: string;
    installing: string | null;
    message: string;
    log: string;
  };
  limits: { maxUploadMb: number; maxPixels: number; ttlHours: number };
  lastError: string | null;
  version?: string;
}
