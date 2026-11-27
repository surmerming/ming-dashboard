import { apiFetch } from '../lib/api';
import type { Priority, Todo } from '../types';

export type TodoDto = {
  id: string;
  title: string;
  status: string;
  priority: number;
  start_at: string | null;
  end_at: string | null;
};

export type TodoPayload = {
  title: string;
  priority: number;
  start_at: string | null;
  end_at: string | null;
  status?: string;
  after_id?: string | null;
};

const priorityValues: Record<Priority, number> = { 高: 2, 中: 1, 低: 0 };
const priorityLabels: Record<number, Priority> = { 2: '高', 1: '中', 0: '低' };

export const priorityToValue = (priority: Priority) => priorityValues[priority];

// datetime-local 的值为 YYYY-MM-DDTHH:mm，接口需要带秒的 ISO 时间
export const dateTimeToIso = (value: string) => (value ? `${value.slice(0, 16)}:00` : null);

export function toTodo(dto: TodoDto): Todo {
  return {
    id: dto.id,
    title: dto.title,
    priority: priorityLabels[dto.priority] ?? '中',
    start: dto.start_at ? dto.start_at.slice(0, 16) : '',
    end: dto.end_at ? dto.end_at.slice(0, 16) : '',
    done: dto.status === 'completed',
  };
}

export const listTodos = () => apiFetch<TodoDto[]>('/api/todos');

export const createTodo = (payload: TodoPayload) => apiFetch<TodoDto>('/api/todos', { method: 'POST', body: JSON.stringify(payload) });

export const updateTodo = (id: string, payload: TodoPayload) =>
  apiFetch<{ id: string }>(`/api/todos/${id}`, { method: 'PUT', body: JSON.stringify(payload) });

export const deleteTodo = (id: string) => apiFetch<{ id: string; status: string }>(`/api/todos/${id}`, { method: 'DELETE' });
