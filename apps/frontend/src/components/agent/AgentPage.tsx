import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import 'highlight.js/styles/github.css';
import { Icon } from '../Icon';
import { AgentOutputModal } from './AgentOutputModal';
import { DirectoryPickerModal } from './DirectoryPickerModal';
import { pickDirectory } from '../../host';
import { fetchAgentOutput } from '../../api/agent';
import { renderMarkdown } from '../../lib/previewDocument';
import type { AgentConversation } from '../../api/agent';
import type { AgentFile, AgentMessage } from '../../types';

type Props = {
  messages: AgentMessage[];
  files: AgentFile[];
  model: string;
  sending: boolean;
  activeTaskId: string | null;
  conversations: AgentConversation[];
  conversationsLoading: boolean;
  conversationsError: string;
  activeConversationId: string | null;
  activeConversation: AgentConversation | null;
  onModelChange: (model: string) => void;
  onSend: (prompt: string) => void;
  onRemoveFile: (path: string) => void;
  onPickFiles: () => void;
  onAttachGroup: (file: AgentFile) => void;
  onNotice: (message: string) => void;
  onCancel: () => void;
  onOpenConversation: (id: string) => Promise<boolean>;
  onRefreshConversations: () => void;
};

const taskPresets = [
  { label: '总结', prompt: '请总结这些文件的内容，提炼核心结论和重要细节。' },
  { label: '提取要点', prompt: '请从这些文件中提取关键要点，用清晰的列表输出。' },
  { label: '改写润色', prompt: '请改写并润色这些文件的内容，保持原意，让表达更清晰流畅。' },
  { label: '翻译成英文', prompt: '请将这些文件的内容翻译成英文，保留原有结构和格式。' },
  { label: '对比文件', prompt: '请对比这些文件的内容，列出主要差异、共同点和需要注意的地方。' },
  { label: '生成文档', prompt: '请根据这些材料生成一份结构完整的 Markdown 文档，包含标题、摘要和正文。' },
];

function fileName(path: string) {
  return path.split(/[\\/]/).filter(Boolean).pop() || path;
}

function conversationTime(value: string) {
  return value.slice(5, 16).replace('T', ' ');
}

function AgentMarkdown({ content }: { content: string }) {
  const html = useMemo(
    () =>
      DOMPurify.sanitize(renderMarkdown(content), {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['style', 'form'],
        FORBID_ATTR: ['style'],
      }),
    [content],
  );
  return <div className="agent-markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function AgentPage({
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
  onModelChange,
  onSend,
  onRemoveFile,
  onPickFiles,
  onAttachGroup,
  onNotice,
  onCancel,
  onOpenConversation,
  onRefreshConversations,
}: Props) {
  const [input, setInput] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [outputPreview, setOutputPreview] = useState<{ name: string; extension: string; content: string } | null>(null);
  const [outputLoading, setOutputLoading] = useState(false);
  const [historyAnchor, setHistoryAnchor] = useState<{ maxHeight: number } | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const historyButtonRef = useRef<HTMLButtonElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const previousDockTop = useRef<number | null>(null);
  const stickToBottom = useRef(true);
  const ready = Boolean(input.trim()) && !sending;
  const hasThread = messages.length > 0;
  const workspace = files.find((file) => file.kind === 'directory') || null;
  const attachments = files.filter((file) => file.kind !== 'directory');

  useLayoutEffect(() => {
    const element = dockRef.current;
    if (!element) return;
    const top = element.getBoundingClientRect().top;
    const previous = previousDockTop.current;
    previousDockTop.current = top;
    if (previous === null || Math.abs(previous - top) < 1) return;
    element.animate([{ transform: `translateY(${previous - top}px)` }, { transform: 'translateY(0)' }], {
      duration: 420,
      easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
    });
  }, [hasThread]);

  useEffect(() => {
    const element = threadRef.current;
    if (!element || !stickToBottom.current) return;
    element.scrollTop = element.scrollHeight;
  }, [messages]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHistoryOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  useEffect(() => {
    if (!historyOpen) return;
    const closeOnResize = () => setHistoryOpen(false);
    window.addEventListener('resize', closeOnResize);
    return () => window.removeEventListener('resize', closeOnResize);
  }, [historyOpen]);

  function toggleHistory() {
    if (historyOpen) {
      setHistoryOpen(false);
      return;
    }
    const rect = historyButtonRef.current?.getBoundingClientRect();
    setHistoryAnchor(rect ? { maxHeight: Math.max(160, Math.min(380, rect.top - 24)) } : null);
    setHistoryOpen(true);
  }

  function submit() {
    const value = input.trim();
    if (!value || sending) return;
    onSend(value);
    setInput('');
  }

  async function chooseGroup() {
    if (picking) return;
    setPicking(true);
    try {
      const result = await pickDirectory();
      if (result.status === 'picked') {
        const name = result.path.split(/[\\/]/).filter(Boolean).pop() || result.path;
        onAttachGroup({ name, path: result.path, kind: 'directory' });
        onNotice(`已选择工作空间：${name}`);
      } else if (result.status === 'unavailable') {
        setPickerOpen(true);
      }
    } finally {
      setPicking(false);
    }
  }

  async function openOutput(path: string) {
    if (outputLoading) return;
    setOutputLoading(true);
    try {
      const file = await fetchAgentOutput(path);
      setOutputPreview({ name: file.name, extension: file.extension, content: file.content });
    } catch {
      onNotice('无法预览该文件，请确认文件仍然存在');
    } finally {
      setOutputLoading(false);
    }
  }

  async function selectConversation(id: string) {
    const opened = await onOpenConversation(id);
    if (opened) setHistoryOpen(false);
    else onNotice('请先等待当前任务结束');
  }

  return (
    <section className={`agent-page${hasThread ? ' has-thread' : ''}`}>
      <div
        className="agent-thread"
        ref={threadRef}
        onScroll={(event) => {
          const element = event.currentTarget;
          stickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
        }}
      >
        {hasThread && (
          <div className="agent-thread-inner">
            {messages.map((message) => (
              <div
                className={`agent-message ${message.role}${message.failed ? ' failed' : ''}${message.pending ? ' pending' : ''}${message.cancelled ? ' cancelled' : ''}`}
                key={message.id}
                aria-label={message.role === 'user' ? '你的提问' : 'Agent 回答'}
              >
                <div className="agent-body">
                  <div className="agent-bubble">
                    {message.text ? (
                      message.role === 'agent' && !message.failed && !message.cancelled ? (
                        <AgentMarkdown content={message.text} />
                      ) : (
                        <p>{message.text}</p>
                      )
                    ) : message.pending ? (
                      <p className="agent-typing">正在思考…</p>
                    ) : null}
                    {message.files.length > 0 && (
                      <div className="agent-message-files">
                        {message.files.map((name) => (
                          <span key={name}>{name}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  {message.outputFiles && message.outputFiles.length > 0 && (
                    <div className="agent-output-files">
                      {message.outputFiles.map((path) => (
                        <button key={path} title={path} disabled={outputLoading} onClick={() => void openOutput(path)}>
                          <Icon name="clip" small />
                          <span>{fileName(path)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="agent-dock" ref={dockRef}>
        <div className="agent-toprow">
          {!hasThread && (
            <div className="agent-presets" aria-label="常用任务">
              {taskPresets.map((preset) => (
                <button
                  key={preset.label}
                  onClick={() => {
                    setInput(preset.prompt);
                    inputRef.current?.focus();
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
          <div className="agent-histbar">
            <button
              ref={historyButtonRef}
              className={`agent-icon${historyOpen ? ' active' : ''}`}
              title="对话历史"
              aria-label="对话历史"
              aria-expanded={historyOpen}
              onClick={toggleHistory}
            >
              <Icon name="clock" />
            </button>
            {activeConversation && <span className="agent-conv-title">{activeConversation.title}</span>}
            {historyOpen && (
              <>
                <button className="agent-history-mask" aria-label="关闭对话历史" onClick={() => setHistoryOpen(false)} />
                <div
                  className="agent-history-pop"
                  role="dialog"
                  aria-label="对话历史"
                  style={{ maxHeight: historyAnchor?.maxHeight ?? 380 }}
                >
                  <header className="agent-history-pop-head">
                    <span>对话历史</span>
                  </header>
                  {conversationsError ? (
                    <div className="agent-history-error">
                      <span>{conversationsError}</span>
                      <button className="text-link" onClick={onRefreshConversations}>
                        重试
                      </button>
                    </div>
                  ) : conversations.length === 0 ? (
                    <div className="agent-history-empty">
                      <p>{conversationsLoading ? '正在加载…' : '还没有对话'}</p>
                      {!conversationsLoading && <span>发送任务后会自动记录在此。</span>}
                    </div>
                  ) : (
                    <div className="agent-history-list">
                      {conversations.map((item) => (
                        <button
                          className={`agent-history-item${item.id === activeConversationId ? ' active' : ''}`}
                          key={item.id}
                          onClick={() => void selectConversation(item.id)}
                        >
                          <span className="agent-history-main">
                            <strong>{item.title}</strong>
                            <small>
                              {conversationTime(item.updated_at)} · {item.task_count ?? 0} 轮对话
                            </small>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="agent-composer">
          {attachments.length > 0 && (
            <div className="agent-files">
              {attachments.map((file) => (
                <span className="agent-file" key={file.path}>
                  <Icon name="clip" small />
                  <span className="agent-file-name" title={file.path}>
                    {file.name}
                  </span>
                  <button aria-label={`移除 ${file.name}`} onClick={() => onRemoveFile(file.path)}>
                    <Icon name="x" small />
                  </button>
                </span>
              ))}
            </div>
          )}
          <textarea
            ref={inputRef}
            className="agent-input"
            value={input}
            autoFocus
            placeholder="今天帮你做些什么？@ 添加上下文，/ 调用技能与指令"
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
          />
          <div className="agent-actions">
            <div className="agent-actions-left">
              <button className="agent-icon accent" title="添加上下文" aria-label="添加上下文" onClick={onPickFiles}>
                <Icon name="plus" />
              </button>
            </div>
            <div className="agent-actions-right">
              <label className="agent-model">
                <select value={model} aria-label="选择模型" onChange={(event) => onModelChange(event.target.value)}>
                  <option value="deepseek-chat">deepseek-chat</option>
                  <option value="deepseek-reasoner">deepseek-reasoner</option>
                </select>
                <Icon name="down" small />
              </label>
              {sending ? (
                <button className="agent-send stop" disabled={!activeTaskId} aria-label="停止任务" title="停止任务" onClick={onCancel}>
                  <Icon name="pause" />
                </button>
              ) : (
                <button className={`agent-send${ready ? ' ready' : ''}`} disabled={!ready} aria-label="发送" onClick={submit}>
                  <Icon name="send" />
                </button>
              )}
            </div>
          </div>
          <div className="agent-tools">
            <button
              title={workspace ? `工作空间：${workspace.path}` : '选择工作空间'}
              disabled={picking}
              onClick={() => void chooseGroup()}
            >
              <Icon name="folder" small />
              {picking ? '正在选择…' : workspace ? workspace.name : '选择工作空间'}
              <Icon name="down" small />
            </button>
            <button onClick={() => onNotice('权限设置将在后续开放')}>
              <Icon name="shield" small />
              允许完全访问
              <Icon name="down" small />
            </button>
          </div>
        </div>
        <p className="agent-hint">Enter 发送 · Shift + Enter 换行 · 回答会自动保存到工作空间，点击文件卡片可预览</p>
      </div>

      {pickerOpen && (
        <DirectoryPickerModal
          onClose={() => setPickerOpen(false)}
          onSelect={(path, name) => {
            onAttachGroup({ name, path, kind: 'directory' });
            setPickerOpen(false);
            onNotice(`已选择工作空间：${name}`);
          }}
        />
      )}
      {outputPreview && (
        <AgentOutputModal
          key={outputPreview.name}
          name={outputPreview.name}
          extension={outputPreview.extension}
          content={outputPreview.content}
          onClose={() => setOutputPreview(null)}
        />
      )}
    </section>
  );
}
