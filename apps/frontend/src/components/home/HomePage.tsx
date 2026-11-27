import type { RefObject } from 'react';
import { Icon } from '../Icon';
import { TodoRow } from '../todo/TodoRow';
import { getTodoStage } from '../../lib/todo';
import { dateKey, formatTimer, pad } from '../../lib/date';
import type { PageId, Schedule, Todo, TodoActions } from '../../types';

type Props = {
  now: Date;
  is24Hour: boolean;
  onToggleFormat: () => void;
  focusSeconds: number;
  focusRunning: boolean;
  onToggleFocus: () => void;
  onResetFocus: () => void;
  todos: Todo[];
  todoActions: TodoActions;
  sortedSchedules: Schedule[];
  onNavigate: (page: PageId) => void;
  todoSectionRef: RefObject<HTMLElement | null>;
};

export function HomePage({
  now,
  is24Hour,
  onToggleFormat,
  focusSeconds,
  focusRunning,
  onToggleFocus,
  onResetFocus,
  todos,
  todoActions,
  sortedSchedules,
  onNavigate,
  todoSectionRef,
}: Props) {
  const hour = now.getHours();
  const greeting = hour < 6 ? '夜深了' : hour < 12 ? '上午好' : hour < 18 ? '下午好' : '晚上好';
  const displayHour = is24Hour ? hour : hour % 12 || 12;
  const timeText = `${pad(displayHour)}:${pad(now.getMinutes())}`;
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(now);
  const dateLabel = `${now.getMonth() + 1} 月 ${now.getDate()} 日 ${weekday}`;
  const fullDateLabel = `${now.getFullYear()} 年 ${dateLabel}`;
  const today = dateKey(now);
  const todaySchedules = sortedSchedules.filter((item) => item.date === today);
  const nextSchedule = todaySchedules.find(
    (item) => Number(item.start.slice(0, 2)) * 60 + Number(item.start.slice(3)) >= hour * 60 + now.getMinutes(),
  );
  const pendingTodos = todos.filter((item) => !item.done).length;
  const completedTodos = todos.filter((item) => item.done).length;
  const overdueTodos = todos.filter((item) => getTodoStage(item, now) === 'incomplete').length;

  async function addTodo(afterId?: string) {
    const id = await todoActions.add(afterId);
    if (!id) return;
    window.setTimeout(() => document.querySelector<HTMLInputElement>(`[data-todo-id="${id}"] .todo-title`)?.focus(), 0);
  }

  function createFromQuickAction() {
    onNavigate('home');
    void addTodo();
    window.setTimeout(() => todoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{greeting}</h1>
          <p>
            {dateLabel} · 今天有 {todaySchedules.length} 项日程、{pendingTodos} 项待办
          </p>
        </div>
      </div>
      <div className="home-grid">
        <section className="card clock-card">
          <div className="card-title">
            <h2>当前时间</h2>
            <button className="format-badge" onClick={onToggleFormat}>
              {is24Hour ? '24 小时制' : '12 小时制'}
            </button>
          </div>
          <div className="big-time">
            {timeText}
            <span>:{pad(now.getSeconds())}</span>
          </div>
          <p className="clock-date">{fullDateLabel} · Asia/Shanghai</p>
          <div className="clock-actions">
            <span className="countdown-chip">倒计时 08:30</span>
            <button
              className={`focus-chip${focusRunning ? ' running' : ''}`}
              onClick={onToggleFocus}
              onDoubleClick={onResetFocus}
              title="单击开始或暂停，双击重置"
            >
              番茄钟 <strong>{formatTimer(focusSeconds)}</strong>
              <Icon name={focusRunning ? 'pause' : 'right'} small />
            </button>
          </div>
        </section>

        <section className="card overview-card">
          <div className="card-title">
            <h2>今日概览</h2>
            <button className="text-link" onClick={() => onNavigate('calendar')}>
              查看日程
            </button>
          </div>
          <div className="stat-row">
            <div className="stat blue">
              <span>今日事件</span>
              <strong>{todaySchedules.length}</strong>
            </div>
            <div className="stat red">
              <span>逾期未完成</span>
              <strong>{overdueTodos}</strong>
            </div>
            <div className="stat green">
              <span>已完成</span>
              <strong>{completedTodos}</strong>
            </div>
          </div>
          <div className="next-event">
            <span className="event-marker" />
            <div>
              <small>{nextSchedule ? `接下来 · ${nextSchedule.start}` : '今日日程'}</small>
              <strong>{nextSchedule ? `${nextSchedule.title} · ${nextSchedule.place}` : '今日日程已全部结束'}</strong>
            </div>
            {nextSchedule && <span className="upcoming-badge">即将开始</span>}
          </div>
        </section>

        <section className="card quick-card">
          <div className="card-title">
            <h2>快速操作</h2>
          </div>
          <div className="quick-grid">
            <button onClick={createFromQuickAction}>
              <Icon name="check" />
              <span>新建待办</span>
            </button>
            <button onClick={() => onNavigate('calendar')}>
              <Icon name="calendar" />
              <span>查看日程</span>
            </button>
            <button onClick={() => onNavigate('search')}>
              <Icon name="search" />
              <span>搜索文件</span>
            </button>
            <button onClick={() => onNavigate('agent')}>
              <Icon name="agent" />
              <span>办公 Agent</span>
            </button>
          </div>
        </section>

        <section className="card schedule-card">
          <div className="card-title">
            <h2>已创建日程</h2>
            <button className="text-link" onClick={() => onNavigate('calendar')}>
              管理日程
            </button>
          </div>
          <div className="schedule-list">
            {sortedSchedules.slice(0, 4).map((event) => (
              <div className="schedule-row" key={event.id}>
                <span className="event-marker" />
                <time>
                  {event.date.slice(5).replace('-', '/')} {event.start}
                </time>
                <div>
                  <strong>{event.title}</strong>
                  <small>{event.place}</small>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card todo-card" ref={todoSectionRef}>
          <div className="card-title">
            <h2>
              待办 <span>{pendingTodos}</span>
            </h2>
            <button className="text-link" onClick={() => onNavigate('todo')}>
              全部
            </button>
          </div>
          <div className="todo-list">
            {todos.map((todo) => (
              <TodoRow
                key={todo.id}
                todo={todo}
                variant="compact"
                onToggle={todoActions.toggle}
                onChange={todoActions.update}
                onAddAfter={addTodo}
                onDelete={todoActions.remove}
              />
            ))}
          </div>
          <button className="add-todo" onClick={() => void addTodo()}>
            <Icon name="plus" small />
            新建一条
          </button>
        </section>
      </div>
    </>
  );
}
