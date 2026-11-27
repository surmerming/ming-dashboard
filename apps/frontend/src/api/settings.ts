import { apiFetch } from '../lib/api';

export type DeepSeekSettings = {
  configured: boolean;
  preview: string;
};

export const getDeepSeekSettings = () => apiFetch<DeepSeekSettings>('/api/settings/deepseek');

export const saveDeepSeekApiKey = (apiKey: string) =>
  apiFetch<DeepSeekSettings>('/api/settings/deepseek', {
    method: 'PUT',
    body: JSON.stringify({ api_key: apiKey }),
  });
