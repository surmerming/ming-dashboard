import { apiBaseUrl } from './api';
import type { EngineStatus, HistoryItem, TaskResult } from '../components/image/types';

export class ImageApiError extends Error {
  code: string;

  constructor(message: string, code = 'error') {
    super(message);
    this.code = code;
  }
}

type Progress = (ratio: number) => void;

function parseError(raw: string, status: number): ImageApiError {
  try {
    const body = JSON.parse(raw) as { detail?: unknown };
    const detail = body.detail;
    if (typeof detail === 'string') return new ImageApiError(detail, String(status));
    if (Array.isArray(detail)) {
      const first = detail[0] as { msg?: string } | undefined;
      return new ImageApiError(first?.msg || `请求失败（${status}）`, 'validation_error');
    }
    if (detail && typeof detail === 'object' && 'message' in detail) {
      const value = detail as { message: string; code?: string };
      return new ImageApiError(value.message, value.code ?? String(status));
    }
  } catch {
    /* ignore */
  }
  return new ImageApiError(raw?.slice(0, 200) || `请求失败（${status}）`, String(status));
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const base = await apiBaseUrl();
  const response = await fetch(`${base}${path}`, init);
  const text = await response.text();
  if (!response.ok) throw parseError(text, response.status);
  return (text ? JSON.parse(text) : null) as T;
}

async function postForm<T>(path: string, form: FormData, onProgress?: Progress): Promise<T> {
  const base = await apiBaseUrl();
  return await new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}${path}`, true);
    xhr.responseType = 'text';
    xhr.timeout = 240_000;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as T);
        } catch {
          reject(new ImageApiError('响应解析失败', 'parse'));
        }
      } else {
        reject(parseError(xhr.responseText, xhr.status));
      }
    };
    xhr.onerror = () => reject(new ImageApiError('网络异常，请确认本地后端服务正在运行', 'network'));
    xhr.ontimeout = () => reject(new ImageApiError('处理超时，请换一张更小的图片重试', 'timeout'));
    xhr.send(form);
  });
}

export const imageApi = {
  engine: () => request<EngineStatus>('/api/image/engine'),
  install: (tier: 'core' | 'all') =>
    request<EngineStatus>('/api/image/engine/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier }),
    }),
  cancel: () => request<EngineStatus>('/api/image/engine/cancel', { method: 'POST' }),
  history: () => request<HistoryItem[]>('/api/image/history'),
  deleteTask: (taskId: string) => request<{ ok: boolean }>(`/api/image/tasks/${taskId}`, { method: 'DELETE' }),
  compress: (form: FormData, onProgress?: Progress) => postForm<TaskResult>('/api/image/compress', form, onProgress),
  watermark: (form: FormData, onProgress?: Progress) => postForm<TaskResult>('/api/image/watermark/inpaint', form, onProgress),
  background: (form: FormData, onProgress?: Progress) => postForm<TaskResult>('/api/image/background/remove', form, onProgress),
};
