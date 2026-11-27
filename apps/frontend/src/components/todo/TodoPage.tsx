import { useMemo, useState } from 'react';
import { Icon } from '../Icon';
import { TodoRow } from './TodoRow';
import { getTodoStage, todoStageLabels, todoStages } from '../../lib/todo';
import type { Todo, TodoActions, TodoStage } from '../../types';

type Props = {
  todos: Todo[];
  actions: TodoActions;
  now: Date;
};

export function TodoPage({ todos, actions, now }: Props) {
  const [stage, setStage] = useState<TodoStage>('in-progress');

  const counts = useMemo(() => {
    const result: Record<TodoStage, number> = { 'in-progress': 0, upcoming: 0, completed: 0, incomplete: 0 };
    todos.forEach((todo) => {
      result[getTodoStage(todo, now)] += 1;
    });
    return result;
  }, [todos, now]);
  const visibleTodos = todos.filter((todo) => getTodoStage(todo, now) === stage);

  async function addTodo(afterId?: string) {
    setStage('in-progress');
    const id = await actions.add(afterId);
    if (!id) return;
    window.setTimeout(() => document.querySelector<HTMLInputElement>(`[data-todo-id="${id}"] .todo-title`)?.focus(), 0);
  }

  return (
    <section className="todo-page">
      <div className="page-heading">
        <div>
          <h1>待办事项</h1>
          <p>填写标题与开始、结束时间，系统会按当前时间自动归类。</p>
        </div>
      </div>
      <div className="todo-tabs" role="tablist" aria-label="待办分类">
        {todoStages.map((item) => (
          <button
            key={item}
            role="tab"
            aria-selected={stage === item}
            className={`todo-tab${stage === item ? ' active' : ''}`}
            onClick={() => setStage(item)}
          >
            {todoStageLabels[item]}
            <span>{counts[item]}</span>
          </button>
        ))}
      </div>
      <div className="card todo-page-card">
        <div className="todo-list">
          {visibleTodos.length ? (
            visibleTodos.map((todo) => (
              <TodoRow
                key={todo.id}
                todo={todo}
                onToggle={actions.toggle}
                onChange={actions.update}
                onAddAfter={addTodo}
                onDelete={actions.remove}
              />
            ))
          ) : (
            <div className="todo-empty">「{todoStageLabels[stage]}」下暂无待办</div>
          )}
        </div>
        <button className="add-todo" onClick={() => void addTodo()}>
          <Icon name="plus" small />
          新建一条待办
        </button>
      </div>
    </section>
  );
}
