import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelAgentTask, getAgentTask, listAgentTasks, runAgentTask } from '../api/agent';
import type { AgentContextMessage, AgentTask } from '../api/agent';
import type { AgentFile, AgentMessage } from '../types';

function failureText(error: string) {
  if (error.includes('DEEPSEEK_API_KEY')) return '尚未配置 DeepSeek API Key，请点击右上角“设置”填写。';
  return error ? `任务执行失败：${error}` : '任务执行失败，请稍后重试。';
}

function conversationHistory(messages: AgentMessage[]): AgentContextMessage[] {
  const history: AgentContextMessage[] = [];
  let question: AgentMessage | null = null;
  for (const message of messages) {
    if (message.role === 'user') {
      question = message;
      continue;
    }
    if (message.pending) continue;
    if (question && !message.failed && !message.cancelled) {
      history.push({ role: 'user', content: question.text }, { role: 'assistant', content: message.text });
    }
    question = null;
  }
  return history.slice(-12);
}

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export function useAgentChat() {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [files, setFiles] = useState<AgentFile[]>([]);
  const [model, setModel] = useState('deepseek-chat');
  const [sending, setSending] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<AgentTask[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const seqRef = useRef(0);
  const runRef = useRef(0);
  const activeTaskRef = useRef<string | null>(null);

  const refreshTasks = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      setTasks(await listAgentTasks());
    } catch {
      setHistoryError('任务历史加载失败，请确认后端服务已启动。');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshTasks();
  }, [refreshTasks]);

  const nextId = () => `msg-${++seqRef.current}`;

  const attach = useCallback((file: AgentFile) => {
    setFiles((current) => {
      if (file.kind === 'directory') return [...current.filter((item) => item.kind !== 'directory'), file];
      return current.some((item) => item.path === file.path) ? current : [...current, file];
    });
  }, []);

  const removeFile = useCallback((path: string) => {
    setFiles((current) => current.filter((item) => item.path !== path));
  }, []);

  const send = useCallback(
    async (prompt: string) => {
      const text = prompt.trim();
      if (!text || sending) return;
      const history = conversationHistory(messages);
      const attachments = files;
      const pendingId = nextId();
      const runId = ++runRef.current;
      setMessages((current) => [
        ...current,
        { id: nextId(), role: 'user', text, files: attachments.map((file) => file.name) },
        { id: pendingId, role: 'agent', text: '正在提交任务…', files: [], pending: true },
      ]);
      setFiles((current) => current.filter((file) => file.kind === 'directory'));
      setSending(true);
      try {
        const reply = await runAgentTask(
          text,
          attachments.map((file) => file.path),
          model,
          history,
        );
        if (runId !== runRef.current) return;
        activeTaskRef.current = reply.id;
        setActiveTaskId(reply.id);
        setMessages((current) =>
          current.map((message) => (message.id === pendingId ? { ...message, text: '执行中…', taskId: reply.id } : message)),
        );
        void refreshTasks();
        let task = await getAgentTask(reply.id);
        while (runId === runRef.current && (task.status === 'queued' || task.status === 'running')) {
          await wait(800);
          if (runId !== runRef.current) return;
          task = await getAgentTask(reply.id);
        }
        if (runId !== runRef.current) return;
        setMessages((current) =>
          current.map((message) =>
            message.id === pendingId
              ? task.status === 'succeeded' && task.output
                ? { ...message, text: task.output || '', pending: false }
                : task.status === 'cancelled'
                  ? { ...message, text: '任务已取消。', pending: false, cancelled: true }
                  : { ...message, text: failureText(task.error_message || ''), pending: false, failed: true }
              : message,
          ),
        );
      } catch {
        if (runId === runRef.current) {
          const started = Boolean(activeTaskRef.current);
          setMessages((current) =>
            current.map((message) =>
              message.id === pendingId
                ? {
                    ...message,
                    text: started ? '进度查询失败，任务可能仍在后台运行，请在任务历史中刷新查看。' : '调用失败，请确认后端服务已启动。',
                    pending: false,
                    failed: true,
                  }
                : message,
            ),
          );
        }
      } finally {
        if (runId === runRef.current) {
          activeTaskRef.current = null;
          setActiveTaskId(null);
          setSending(false);
          void refreshTasks();
        }
      }
    },
    [files, messages, model, refreshTasks, sending],
  );

  const cancel = useCallback(async () => {
    const taskId = activeTaskRef.current;
    if (!taskId) return;
    try {
      await cancelAgentTask(taskId);
    } catch {
      void refreshTasks();
      return;
    }
    runRef.current++;
    activeTaskRef.current = null;
    setActiveTaskId(null);
    setSending(false);
    setMessages((current) =>
      current.map((message) =>
        message.taskId === taskId ? { ...message, text: '任务已取消。', pending: false, cancelled: true } : message,
      ),
    );
    void refreshTasks();
  }, [refreshTasks]);

  return {
    messages,
    files,
    model,
    sending,
    activeTaskId,
    tasks,
    historyLoading,
    historyError,
    setModel,
    attach,
    removeFile,
    send,
    cancel,
    refreshTasks,
  };
}
