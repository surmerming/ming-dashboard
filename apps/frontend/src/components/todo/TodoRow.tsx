import { Icon } from '../Icon';
import { formatTodoRange } from '../../lib/todo';
import type { Priority, Todo } from '../../types';

const priorities: Priority[] = ['高', '中', '低'];

type Props = {
  todo: Todo;
  variant?: 'full' | 'compact';
  onToggle: (id: string) => void;
  onChange: (id: string, patch: Partial<Todo>) => void;
  onAddAfter: (id: string) => void;
  onDelete: (id: string) => void;
};

export function TodoRow({ todo, variant = 'full', onToggle, onChange, onAddAfter, onDelete }: Props) {
  function changeStart(value: string) {
    const patch: Partial<Todo> = { start: value };
    if (value && todo.end && todo.end < value) patch.end = value;
    onChange(todo.id, patch);
  }

  function changeEnd(value: string) {
    const patch: Partial<Todo> = { end: value };
    if (value && todo.start && value < todo.start) patch.start = value;
    onChange(todo.id, patch);
  }

  return (
    <div className={`todo-row${todo.done ? ' done' : ''}`} data-todo-id={todo.id}>
      <button className="todo-check" aria-label={todo.done ? '恢复待办' : '完成待办'} onClick={() => onToggle(todo.id)}>
        {todo.done && '✓'}
      </button>
      <div className="todo-body">
        <input
          className="todo-title"
          value={todo.title}
          placeholder="标题 + 描述"
          onChange={(event) => onChange(todo.id, { title: event.target.value })}
        />
        {variant === 'full' ? (
          <div className="todo-time-range">
            <input
              className="todo-time-input"
              type="datetime-local"
              aria-label="开始时间"
              title="开始时间"
              value={todo.start}
              onChange={(event) => changeStart(event.target.value)}
            />
            <span className="todo-time-sep">→</span>
            <input
              className="todo-time-input"
              type="datetime-local"
              aria-label="结束时间"
              title="结束时间"
              value={todo.end}
              onChange={(event) => changeEnd(event.target.value)}
            />
          </div>
        ) : (
          <span className="todo-time-text">{formatTodoRange(todo.start, todo.end)}</span>
        )}
      </div>
      <select
        className={`todo-priority priority-${todo.priority}`}
        aria-label="优先级"
        value={todo.priority}
        onChange={(event) => onChange(todo.id, { priority: event.target.value as Priority })}
      >
        {priorities.map((priority) => (
          <option key={priority}>{priority}</option>
        ))}
      </select>
      <button className="icon-button" aria-label="在下方新建待办" onClick={() => onAddAfter(todo.id)}>
        <Icon name="plus" small />
      </button>
      <button className="icon-button delete-button" aria-label="删除待办" onClick={() => onDelete(todo.id)}>
        <Icon name="trash" small />
      </button>
    </div>
  );
}
