import { useCallback, useEffect, useRef, useState } from 'react';
import { createTodo, dateTimeToIso, deleteTodo, listTodos, priorityToValue, toTodo, updateTodo } from '../api/todos';
import type { Todo, TodoActions } from '../types';

const TITLE_SAVE_DELAY = 500;

export function useTodos(onError: (message: string) => void) {
  const [todos, setTodos] = useState<Todo[]>([]);
  const todosRef = useRef<Todo[]>([]);
  const saveTimersRef = useRef(new Map<string, number>());

  const replace = useCallback((next: Todo[]) => {
    todosRef.current = next;
    setTodos(next);
  }, []);

  const load = useCallback(async () => {
    try {
      replace((await listTodos()).map(toTodo));
    } catch {
      onError('待办加载失败，请确认后端服务已启动');
    }
  }, [onError, replace]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(
    () => () => {
      saveTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      saveTimersRef.current.clear();
    },
    [],
  );

  const persist = useCallback(
    async (todo: Todo) => {
      try {
        await updateTodo(todo.id, {
          title: todo.title,
          priority: priorityToValue(todo.priority),
          start_at: dateTimeToIso(todo.start),
          end_at: dateTimeToIso(todo.end),
          status: todo.done ? 'completed' : 'open',
        });
      } catch {
        onError('待办保存失败，请确认后端服务已启动');
      }
    },
    [onError],
  );

  const queueSave = useCallback(
    (todo: Todo, immediate: boolean) => {
      const pending = saveTimersRef.current.get(todo.id);
      if (pending) window.clearTimeout(pending);
      if (immediate) {
        saveTimersRef.current.delete(todo.id);
        void persist(todo);
        return;
      }
      const timer = window.setTimeout(() => {
        saveTimersRef.current.delete(todo.id);
        void persist(todo);
      }, TITLE_SAVE_DELAY);
      saveTimersRef.current.set(todo.id, timer);
    },
    [persist],
  );

  const update = useCallback(
    (id: string, patch: Partial<Todo>) => {
      const current = todosRef.current.find((todo) => todo.id === id);
      if (!current) return;
      const next = { ...current, ...patch };
      replace(todosRef.current.map((todo) => (todo.id === id ? next : todo)));
      queueSave(next, !('title' in patch));
    },
    [queueSave, replace],
  );

  const toggle = useCallback(
    (id: string) => {
      const current = todosRef.current.find((todo) => todo.id === id);
      if (!current) return;
      const next = { ...current, done: !current.done };
      replace(todosRef.current.map((todo) => (todo.id === id ? next : todo)));
      queueSave(next, true);
    },
    [queueSave, replace],
  );

  const remove = useCallback(
    (id: string) => {
      const pending = saveTimersRef.current.get(id);
      if (pending) {
        window.clearTimeout(pending);
        saveTimersRef.current.delete(id);
      }
      replace(todosRef.current.filter((todo) => todo.id !== id));
      deleteTodo(id).catch(() => onError('删除待办失败，请确认后端服务已启动'));
    },
    [onError, replace],
  );

  const add = useCallback(
    async (afterId?: string) => {
      try {
        const item = toTodo(await createTodo({ title: '', priority: 1, start_at: null, end_at: null, after_id: afterId ?? null }));
        const items = todosRef.current;
        const index = afterId ? items.findIndex((todo) => todo.id === afterId) : -1;
        const next = index >= 0 ? [...items.slice(0, index + 1), item, ...items.slice(index + 1)] : [...items, item];
        replace(next);
        return item.id;
      } catch {
        onError('新建待办失败，请确认后端服务已启动');
        return null;
      }
    },
    [onError, replace],
  );

  const actions: TodoActions = { add, update, toggle, remove };
  return { todos, actions };
}
