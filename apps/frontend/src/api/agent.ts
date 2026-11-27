import { apiFetch } from '../lib/api';

export type AgentReply = {
  id: string;
  status: string;
  output: string;
  error: string;
};

export type AgentTask = {
  id: string;
  prompt: string;
  status: string;
  model: string;
  output: string | null;
  error_message: string | null;
  input_files: string[];
  output_files: string[];
  created_at: string;
  updated_at: string;
};

export type AgentContextMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type AgentWritePreview = {
  path: string;
  exists: boolean;
  bytes: number;
  requiresConfirmation: boolean;
};

export function runAgentTask(prompt: string, filePaths: string[], model: string, history: AgentContextMessage[]) {
  return apiFetch<AgentReply>('/api/agent/tasks', {
    method: 'POST',
    body: JSON.stringify({ prompt, file_paths: filePaths, model, history }),
  });
}

export const listAgentTasks = () => apiFetch<AgentTask[]>('/api/agent/tasks');
export const getAgentTask = (id: string) => apiFetch<AgentTask>(`/api/agent/tasks/${id}`);
export const cancelAgentTask = (id: string) =>
  apiFetch<{ id: string; status: string }>(`/api/agent/tasks/${id}/cancel`, { method: 'POST' });

export function previewAgentWrite(path: string, content: string) {
  return apiFetch<AgentWritePreview>('/api/agent/write-preview', {
    method: 'POST',
    body: JSON.stringify({ path, content, overwrite: false }),
  });
}

export function writeAgentResult(path: string, content: string, overwrite: boolean, taskId?: string) {
  return apiFetch<{ path: string; status: string }>('/api/agent/write-confirmed', {
    method: 'POST',
    body: JSON.stringify({ path, content, overwrite, task_id: taskId }),
  });
}
