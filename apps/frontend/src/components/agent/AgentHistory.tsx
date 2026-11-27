import type { AgentTask } from '../../api/agent';

type Props = {
  tasks: AgentTask[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onSelect: (task: AgentTask) => void;
};

const statusLabels: Record<string, string> = {
  succeeded: '成功',
  failed: '失败',
  running: '执行中',
  queued: '排队中',
  cancelled: '已取消',
};

function taskTime(value: string) {
  return value.slice(5, 16).replace('T', ' ');
}

function taskDuration(task: AgentTask) {
  if (task.status === 'running' || task.status === 'queued') return '进行中';
  const duration = Math.max(0, Math.round((Date.parse(task.updated_at) - Date.parse(task.created_at)) / 1000));
  if (!Number.isFinite(duration)) return '';
  if (duration < 60) return `${duration} 秒`;
  return `${Math.floor(duration / 60)} 分 ${duration % 60} 秒`;
}

export function AgentHistory({ tasks, loading, error, onRefresh, onSelect }: Props) {
  return (
    <section className="agent-history" aria-labelledby="agent-history-title">
      <div className="agent-history-head">
        <div>
          <h2 id="agent-history-title">任务历史</h2>
          <span>最近 50 条</span>
        </div>
        <button className="text-link" disabled={loading} onClick={onRefresh}>
          {loading ? '刷新中…' : '刷新'}
        </button>
      </div>
      {error && (
        <div className="agent-history-error">
          <span>{error}</span>
          <button className="text-link" onClick={onRefresh}>
            重试
          </button>
        </div>
      )}
      {!error && tasks.length === 0 && !loading && (
        <div className="agent-history-empty">
          <p>还没有 Agent 任务</p>
          <span>发送一个任务后，可在这里查看结果并保存。</span>
        </div>
      )}
      {tasks.length > 0 && (
        <div className="agent-history-list">
          {tasks.map((task) => (
            <button className="agent-history-item" key={task.id} onClick={() => onSelect(task)}>
              <span className={`agent-task-status ${task.status}`} />
              <span className="agent-history-main">
                <strong>{task.prompt}</strong>
                <small>
                  {taskTime(task.created_at)} · {task.model}
                  {taskDuration(task) ? ` · ${taskDuration(task)}` : ''}
                  {task.input_files.length ? ` · ${task.input_files.length} 个输入文件` : ''}
                  {task.output_files.length ? ` · 已保存 ${task.output_files.length} 个结果` : ''}
                </small>
              </span>
              <span className={`agent-task-label ${task.status}`}>{statusLabels[task.status] || task.status}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
