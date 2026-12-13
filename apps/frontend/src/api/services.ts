import { apiFetch } from '../lib/api';

export type ServiceStatus = 'running' | 'starting' | 'stopped';

export interface Service {
  id: string;
  name: string;
  description: string;
  path: string;
  start_command: string;
  access_url: string;
  ports: number[];
  status: ServiceStatus;
  pid: number | null;
  ready: boolean;
  started_at: number | null;
}

export interface ServicesCatalog {
  items: Service[];
  mine_root: string;
  supported: string[];
}

export function listServices() {
  return apiFetch<ServicesCatalog>('/api/services');
}

export function startService(id: string) {
  return apiFetch<Service>(`/api/services/${encodeURIComponent(id)}/start`, { method: 'POST' });
}

export function stopService(id: string) {
  return apiFetch<Service>(`/api/services/${encodeURIComponent(id)}/stop`, { method: 'POST' });
}

export function getServiceLogs(id: string, lines = 400) {
  return apiFetch<{ id: string; lines: string[] }>(`/api/services/${encodeURIComponent(id)}/logs?lines=${lines}`);
}
