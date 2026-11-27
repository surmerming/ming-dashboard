import { dateKey, pad } from './date';
import type { Todo, TodoStage } from '../types';

export const todoStages: TodoStage[] = ['in-progress', 'upcoming', 'completed', 'incomplete'];

export const todoStageLabels: Record<TodoStage, string> = {
  'in-progress': '正在进行中',
  upcoming: '未开始',
  completed: '已完成',
  incomplete: '未完成',
};

export const nowKey = (now: Date) => `${dateKey(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;

export function getTodoStage(todo: Todo, now: Date): TodoStage {
  if (todo.done) return 'completed';
  const key = nowKey(now);
  if (todo.end && key > todo.end) return 'incomplete';
  if (todo.start && key < todo.start) return 'upcoming';
  return 'in-progress';
}

const timePart = (value: string) => value.slice(11, 16);
const monthDayPart = (value: string) => value.slice(5, 10).replace('-', '/');

export function formatTodoRange(start: string, end: string): string {
  if (start && end) {
    return start.slice(0, 10) === end.slice(0, 10)
      ? `${monthDayPart(start)} ${timePart(start)} – ${timePart(end)}`
      : `${monthDayPart(start)} ${timePart(start)} – ${monthDayPart(end)} ${timePart(end)}`;
  }
  if (start) return `开始 ${monthDayPart(start)} ${timePart(start)}`;
  if (end) return `截止 ${monthDayPart(end)} ${timePart(end)}`;
  return '未设置时间';
}
