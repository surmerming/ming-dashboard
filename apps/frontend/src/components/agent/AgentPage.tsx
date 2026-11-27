import { useEffect, useRef, useState } from 'react';
import { Icon } from '../Icon';
import { AgentHistory } from './AgentHistory';
import { AgentResultModal } from './AgentResultModal';
import type { AgentResultSelection } from './AgentResultModal';
import { DirectoryPickerModal } from './DirectoryPickerModal';
import { pickDirectory } from '../../host';
import type { AgentTask } from '../../api/agent';
import type { AgentFile, AgentMessage } from '../../types';

type Props = {
  messages: AgentMessage[];
  files: AgentFile[];
  model: string;
  sending: boolean;
  activeTaskId: string | null;
  tasks: AgentTask[];
  historyLoading: boolean;
  historyError: string;
  onModelChange: (model: string) => void;
  onSend: (prompt: string) => void;
  onRemoveFile: (path: string) => void;
  onPickFiles: () => void;
  onAttachGroup: (file: AgentFile) => void;
  onNotice: (message: string) => void;
  onCancel: () => void;
  onRefreshTasks: () => void;
};

const taskPresets = [
  { label: '总结', prompt: '请总结这些文件的内容，提炼核心结论和重要细节。' },
  { label: '提取要点', prompt: '请从这些文件中提取关键要点，用清晰的列表输出。' },
  { label: '改写润色', prompt: '请改写并润色这些文件的内容，保持原意，让表达更清晰流畅。' },
  { label: '翻译成英文', prompt: '请将这些文件的内容翻译成英文，保留原有结构和格式。' },
  { label: '对比文件', prompt: '请对比这些文件的内容，列出主要差异、共同点和需要注意的地方。' },
  { label: '生成文档', prompt: '请根据这些材料生成一份结构完整的 Markdown 文档，包含标题、摘要和正文。' },
];

export function AgentPage({
  messages,
  files,
  model,
  sending,
  activeTaskId,
  tasks,
  historyLoading,
  historyError,
  onModelChange,
  onSend,
  onRemoveFile,
  onPickFiles,
  onAttachGroup,
  onNotice,
  onCancel,
  onRefreshTasks,
}: Props) {
  const [input, setInput] = useState('');
  const [preview, setPreview] = useState<AgentResultSelection | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const ready = Boolean(input.trim()) && !sending;
  const workspace = files.find((file) => file.kind === 'directory') || null;
  const attachments = files.filter((file) => file.kind !== 'directory');

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  function submit() {
    const value = input.trim();
    if (!value || sending) return;
    onSend(value);
    setInput('');
  }

  function previewMessage(message: AgentMessage, index: number) {
    const prompt =
      messages
        .slice(0, index)
        .reverse()
        .find((item) => item.role === 'user')?.text || '当前对话';
    setPreview({
      id: message.id,
      taskId: message.taskId,
      title: message.failed ? '错误详情' : message.cancelled ? '任务已取消' : 'Agent 结果',
      prompt,
      content: message.text,
      savable: !message.failed && !message.cancelled,
      retryable: Boolean(message.failed || message.cancelled),
      inputFiles: message.files,
      outputFiles: [],
    });
  }

  function retryMessage(message: AgentMessage, index: number) {
    const prompt = messages
      .slice(0, index)
      .reverse()
      .find((item) => item.role === 'user')?.text;
    if (prompt) onSend(prompt);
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

  function previewTask(task: AgentTask) {
    const content = task.output || task.error_message || (task.status === 'cancelled' ? '任务已取消。' : '任务尚未生成结果。');
    setPreview({
      id: task.id,
      taskId: task.id,
      title: task.status === 'succeeded' ? '历史任务结果' : '历史任务详情',
      prompt: task.prompt,
      content,
      savable: task.status === 'succeeded' && Boolean(task.output?.trim()),
      retryable: task.status === 'failed' || task.status === 'cancelled',
      inputFiles: task.input_files,
      outputFiles: task.output_files,
    });
  }

  return (
    <section className="agent-page">
      <div className="agent-wrap">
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

        {messages.length > 0 && (
          <div className="agent-result">
            {messages.map((message, index) => (
              <div
                className={`agent-message${message.failed ? ' failed' : ''}${message.pending ? ' pending' : ''}${message.cancelled ? ' cancelled' : ''}`}
                key={message.id}
              >
                <span className="agent-who">{message.role === 'user' ? '你' : 'Agent'}</span>
                <div className="agent-body">
                  <p>{message.text}</p>
                  {message.files.length > 0 && (
                    <div className="agent-message-files">
                      {message.files.map((name) => (
                        <span key={name}>{name}</span>
                      ))}
                    </div>
                  )}
                  {message.role === 'agent' && !message.pending && (
                    <div className="agent-message-actions">
                      <button className="small-button" onClick={() => previewMessage(message, index)}>
                        预览
                      </button>
                      {!message.failed && !message.cancelled && (
                        <button className="small-button" onClick={() => previewMessage(message, index)}>
                          保存结果
                        </button>
                      )}
                      {(message.failed || message.cancelled) && (
                        <button className="small-button" disabled={sending} onClick={() => retryMessage(message, index)}>
                          重试
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        )}
        <p className="agent-hint">Enter 发送 · Shift + Enter 换行 · 右上角设置可配置 DeepSeek API</p>
        <AgentHistory tasks={tasks} loading={historyLoading} error={historyError} onRefresh={onRefreshTasks} onSelect={previewTask} />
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
      {preview && (
        <AgentResultModal
          key={preview.id}
          result={preview}
          onClose={() => setPreview(null)}
          onNotice={onNotice}
          onSaved={onRefreshTasks}
          onRetry={(prompt) => {
            if (sending) {
              onNotice('请先停止当前任务');
              return;
            }
            setPreview(null);
            onSend(prompt);
          }}
        />
      )}
    </section>
  );
}
