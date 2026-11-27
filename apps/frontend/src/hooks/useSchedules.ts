import { useCallback, useEffect, useMemo, useState } from 'react';
import { createSchedule, deleteSchedule, listSchedules, updateSchedule } from '../api/schedules';
import type { Schedule, ScheduleValues } from '../types';

export function useSchedules(onError: (message: string) => void) {
  const [schedules, setSchedules] = useState<Schedule[]>([]);

  const load = useCallback(async () => {
    try {
      setSchedules(await listSchedules());
    } catch {
      onError('日程加载失败，请确认后端服务已启动');
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = useCallback(
    async (values: ScheduleValues) => {
      try {
        const item = await createSchedule(values);
        setSchedules((items) => [...items, item]);
        return true;
      } catch {
        onError('新建日程失败，请确认后端服务已启动');
        return false;
      }
    },
    [onError],
  );

  const update = useCallback(
    async (id: string, values: ScheduleValues) => {
      try {
        const color = schedules.find((item) => item.id === id)?.color || 'blue';
        const item = await updateSchedule(id, values, color);
        setSchedules((items) => items.map((current) => (current.id === id ? item : current)));
        return true;
      } catch {
        onError('修改日程失败，请确认后端服务已启动');
        return false;
      }
    },
    [onError, schedules],
  );

  const remove = useCallback(
    async (id: string) => {
      try {
        await deleteSchedule(id);
        setSchedules((items) => items.filter((item) => item.id !== id));
        return true;
      } catch {
        onError('删除日程失败，请确认后端服务已启动');
        return false;
      }
    },
    [onError],
  );

  const sortedSchedules = useMemo(
    () => [...schedules].sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)),
    [schedules],
  );

  return { schedules, sortedSchedules, add, update, remove };
}
