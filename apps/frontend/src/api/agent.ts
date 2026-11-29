import { apiBaseUrl, apiFetch } from '../lib/api';

export type AgentReply = {
  id: string;
  status: string;
  output: string;
  error: string;
  conversation_id: string;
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
  conversation_id: string | null;
  created_at: string;
  updated_at: string;
};

export type AgentConversation = {
  id: string;
  title: string;
  model: string;
  created_at: string;
  updated_at: string;
  task_count?: number;
};

export type AgentConversationDetail = {
  conversation: AgentConversation;
  tasks: AgentTask[];
};

export type AgentContextMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type AgentOutputFile = {
  name: string;
  path: string;
  extension: string;
  content: string;
};

type TaskEvent = {
  id: string;
  status: string;
  output: string;
  error_message: string;
  output_files: string[];
};

type StreamHandlers = {
  onSnapshot?: (output: string) => void;
  onDelta: (text: string) => void;
  onDone: (task: TaskEvent) => void;
  onError: () => void;
};

export function runAgentTask(
  prompt: string,
  filePaths: string[],
  model: string,
  history: AgentContextMessage[],
  conversationId: string | null,
  outputDir?: string,
) {
  return apiFetch<AgentReply>('/api/agent/tasks', {
    method: 'POST',
    body: JSON.stringify({
      prompt,
      file_paths: filePaths,
      model,
      history,
      conversation_id: conversationId,
      output_dir: outputDir,
    }),
  });
}

export const listAgentTasks = () => apiFetch<AgentTask[]>('/api/agent/tasks');
export const getAgentTask = (id: string) => apiFetch<AgentTask>(`/api/agent/tasks/${id}`);
export const cancelAgentTask = (id: string) =>
  apiFetch<{ id: string; status: string }>(`/api/agent/tasks/${id}/cancel`, { method: 'POST' });

export const listAgentConversations = () => apiFetch<AgentConversation[]>('/api/agent/conversations');
export const getAgentConversation = (id: string) => apiFetch<AgentConversationDetail>(`/api/agent/conversations/${encodeURIComponent(id)}`);

export function fetchAgentOutput(path: string) {
  return apiFetch<AgentOutputFile>(`/api/agent/outputs/content?path=${encodeURIComponent(path)}`);
}

export async function streamAgentTask(taskId: string, handlers: StreamHandlers) {
  const base = await apiBaseUrl();
  const source = new EventSource(`${base}/api/agent/tasks/${encodeURIComponent(taskId)}/stream`);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    source.close();
  };
  source.addEventListener('snapshot', (event) => {
    if (closed) return;
    handlers.onSnapshot?.(JSON.parse((event as MessageEvent).data).output ?? '');
  });
  source.addEventListener('delta', (event) => {
    if (closed) return;
    handlers.onDelta(JSON.parse((event as MessageEvent).data).text ?? '');
  });
  source.addEventListener('done', (event) => {
    if (closed) return;
    close();
    handlers.onDone(JSON.parse((event as MessageEvent).data) as TaskEvent);
  });
  source.onerror = () => {
    if (closed) return;
    close();
    handlers.onError();
  };
  return close;
}
