const FALLBACK_API_BASE = 'http://127.0.0.1:8765';

let cachedBase: string | null = null;

export async function apiBaseUrl() {
  if (cachedBase) return cachedBase;
  // 只在 http(s) 环境下探测 runtime.json；Obsidian(app://) 等宿主探测必然 404，会污染控制台
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    try {
      const response = await fetch(new URL('runtime.json', document.baseURI), { cache: 'no-store' });
      if (response.ok) {
        const config = (await response.json()) as { apiBaseUrl?: string };
        cachedBase = config.apiBaseUrl || FALLBACK_API_BASE;
      }
    } catch {
      // 本地 runtime.json 不可用时回退到默认端口
    }
  }
  cachedBase = cachedBase || FALLBACK_API_BASE;
  return cachedBase;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = await apiBaseUrl();
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<T>;
}
