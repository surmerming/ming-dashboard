import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelAgentTask, getAgentConversation, getAgentTask, listAgentConversations, runAgentTask, streamAgentTask } from '../api/agent';
import type { AgentContextMessage, AgentConversation, AgentTask } from '../api/agent';
import type { AgentFile, AgentMessage } from '../types';

function failureText(error: string) {
  if (error.includes('DEEPSEEK_API_KEY')) return '尚未配置 DeepSeek API Key，请点击右上角“设置”填写。';
  return error ? `任务执行失败：${error}` : '任务执行失败，请稍后重试。';
}

function fileName(path: string) {
  return path.split(/[\\/]/).filter(Boolean).pop() || path;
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

function taskMessages(task: AgentTask): AgentMessage[] {
  const user: AgentMessage = {
    id: `user-${task.id}`,
    role: 'user',
    text: task.prompt,
    files: task.input_files.map(fileName),
  };
  const base = { id: `agent-${task.id}`, role: 'agent' as const, files: [], taskId: task.id };
  if (task.status === 'succeeded') return [user, { ...base, text: task.output || '', outputFiles: task.output_files }];
  if (task.status === 'cancelled') return [user, { ...base, text: '任务已取消。', cancelled: true }];
  if (task.status === 'failed') return [user, { ...base, text: failureText(task.error_message || ''), failed: true }];
  return [user, { ...base, text: task.output || '执行中…', pending: true }];
}

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export function useAgentChat() {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [files, setFiles] = useState<AgentFile[]>([]);
  const [model, setModel] = useState('deepseek-chat');
  const [sending, setSending] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<AgentConversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [conversationsError, setConversationsError] = useState('');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const seqRef = useRef(0);
  const runRef = useRef(0);
  const activeTaskRef = useRef<string | null>(null);
  const closeStreamRef = useRef<(() => void) | null>(null);

  const refreshConversations = useCallback(async () => {
    setConversationsLoading(true);
    setConversationsError('');
    try {
      setConversations(await listAgentConversations());
    } catch {
      setConversationsError('对话历史加载失败，请确认后端服务已启动。');
    } finally {
      setConversationsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshConversations();
  }, [refreshConversations]);

  useEffect(() => {
    return () => {
      closeStreamRef.current?.();
      closeStreamRef.current = null;
    };
  }, []);

  const nextId = () => `msg-${++seqRef.current}`;

  const attach = useCallback((file: AgentFile) => {
    setFiles((current) => {
      if (file.kind === 'directory') return [...current.filter((item) => item.kind !== 'directory'), file];
      return current.some((item) => item.path === file.path) ? current : [...current, file];
    });
  }, []);

  const removeFile = useCallback((path: string) => {
    setFiles((current) => current.filter((file) => file.path !== path));
  }, []);

  const finishMessage = useCallback(
    (messageId: string, task: { status: string; output?: string | null; error_message?: string | null; output_files?: string[] }) => {
      setMessages((current) =>
        current.map((message) => {
          if (message.id !== messageId) return message;
          if (task.status === 'succeeded') {
            return { ...message, text: task.output || message.text, pending: false, outputFiles: task.output_files ?? [] };
          }
          if (task.status === 'cancelled') {
            return { ...message, text: message.text || '任务已取消。', pending: false, cancelled: true };
          }
          const reason = failureText(task.error_message || '');
          return { ...message, text: message.text ? `${message.text}\n\n${reason}` : reason, pending: false, failed: true };
        }),
      );
    },
    [],
  );

  const send = useCallback(
    async (prompt: string) => {
      const text = prompt.trim();
      if (!text || sending) return;
      const history = conversationHistory(messages);
      const attachments = files;
      const workspace = attachments.find((file) => file.kind === 'directory');
      const pendingId = nextId();
      const runId = ++runRef.current;
      setMessages((current) => [
        ...current,
        { id: nextId(), role: 'user', text, files: attachments.filter((file) => file.kind !== 'directory').map((file) => file.name) },
        { id: pendingId, role: 'agent', text: '', files: [], pending: true },
      ]);
      setFiles((current) => current.filter((file) => file.kind === 'directory'));
      setSending(true);

      const settle = () => {
        if (runId !== runRef.current) return;
        activeTaskRef.current = null;
        closeStreamRef.current = null;
        setActiveTaskId(null);
        setSending(false);
        void refreshConversations();
      };

      const recover = async (taskId: string) => {
        try {
          let task = await getAgentTask(taskId);
          while (runId === runRef.current && (task.status === 'queued' || task.status === 'running')) {
            await wait(900);
            if (runId !== runRef.current) return;
            task = await getAgentTask(taskId);
          }
          if (runId !== runRef.current) return;
          finishMessage(pendingId, task);
        } catch {
          if (runId !== runRef.current) return;
          setMessages((current) =>
            current.map((message) =>
              message.id === pendingId
                ? { ...message, text: '进度查询失败，任务可能仍在后台运行，请稍后重试。', pending: false, failed: true }
                : message,
            ),
          );
        } finally {
          settle();
        }
      };

      try {
        const reply = await runAgentTask(
          text,
          attachments.map((file) => file.path),
          model,
          history,
          activeConversationId,
          workspace?.path,
        );
        if (runId !== runRef.current) return;
        activeTaskRef.current = reply.id;
        setActiveTaskId(reply.id);
        if (reply.conversation_id) setActiveConversationId(reply.conversation_id);
        setMessages((current) => current.map((message) => (message.id === pendingId ? { ...message, taskId: reply.id } : message)));
        void refreshConversations();
        closeStreamRef.current = await streamAgentTask(reply.id, {
          onSnapshot: (snapshot) => {
            if (runId !== runRef.current || !snapshot) return;
            setMessages((current) => current.map((message) => (message.id === pendingId ? { ...message, text: snapshot } : message)));
          },
          onDelta: (chunk) => {
            if (runId !== runRef.current) return;
            setMessages((current) =>
              current.map((message) => (message.id === pendingId ? { ...message, text: message.text + chunk } : message)),
            );
          },
          onDone: (task) => {
            if (runId !== runRef.current) return;
            finishMessage(pendingId, task);
            settle();
          },
          onError: () => {
            void recover(reply.id);
          },
        });
      } catch {
        if (runId === runRef.current) {
          setMessages((current) =>
            current.map((message) =>
              message.id === pendingId ? { ...message, text: '调用失败，请确认后端服务已启动。', pending: false, failed: true } : message,
            ),
          );
          settle();
        }
      }
    },
    [activeConversationId, files, finishMessage, messages, model, refreshConversations, sending],
  );

  const cancel = useCallback(async () => {
    const taskId = activeTaskRef.current;
    if (!taskId) return;
    closeStreamRef.current?.();
    closeStreamRef.current = null;
    try {
      await cancelAgentTask(taskId);
    } catch {
      void refreshConversations();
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
    void refreshConversations();
  }, [refreshConversations]);

  const openConversation = useCallback(
    async (id: string) => {
      if (sending) return false;
      try {
        const detail = await getAgentConversation(id);
        setActiveConversationId(id);
        setMessages(detail.tasks.flatMap(taskMessages));
        return true;
      } catch {
        setConversationsError('对话加载失败，请确认后端服务已启动。');
        return false;
      }
    },
    [sending],
  );

  const startNewConversation = useCallback(() => {
    if (sending) return false;
    setActiveConversationId(null);
    setMessages([]);
    return true;
  }, [sending]);

  const activeConversation = conversations.find((item) => item.id === activeConversationId) || null;

  return {
    messages,
    files,
    model,
    sending,
    activeTaskId,
    conversations,
    conversationsLoading,
    conversationsError,
    activeConversationId,
    activeConversation,
    setModel,
    attach,
    removeFile,
    send,
    cancel,
    openConversation,
    startNewConversation,
    refreshConversations,
  };
}
