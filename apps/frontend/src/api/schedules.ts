import { apiFetch } from '../lib/api';
import type { CalendarCategory, Schedule, ScheduleColor, ScheduleValues } from '../types';

type ScheduleDto = {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  place: string | null;
  note: string | null;
  repeat_rule: string | null;
  remind: string | null;
  category: CalendarCategory | null;
  color: ScheduleColor | null;
};

function toSchedule(dto: ScheduleDto): Schedule {
  return {
    id: dto.id,
    title: dto.title,
    date: dto.start_at.slice(0, 10),
    start: dto.start_at.slice(11, 16),
    end: dto.end_at.slice(11, 16),
    place: dto.place || '未填写地点',
    note: dto.note || '',
    repeat: dto.repeat_rule || '不重复',
    remind: dto.remind || '不提醒',
    category: dto.category || 'work',
    color: dto.color || 'blue',
  };
}

function toPayload(values: ScheduleValues, color: ScheduleColor) {
  return {
    title: values.title,
    start_at: `${values.date}T${values.start}:00`,
    end_at: `${values.date}T${values.end}:00`,
    all_day: false,
    place: values.place,
    note: values.note,
    repeat_rule: values.repeat,
    remind: values.remind,
    category: values.category,
    color,
  };
}

export async function listSchedules() {
  return (await apiFetch<ScheduleDto[]>('/api/calendar/events')).map(toSchedule);
}

export async function createSchedule(values: ScheduleValues) {
  return toSchedule(
    await apiFetch<ScheduleDto>('/api/calendar/events', {
      method: 'POST',
      body: JSON.stringify(toPayload(values, 'blue')),
    }),
  );
}

export async function updateSchedule(id: string, values: ScheduleValues, color: ScheduleColor) {
  return toSchedule(
    await apiFetch<ScheduleDto>(`/api/calendar/events/${id}`, {
      method: 'PUT',
      body: JSON.stringify(toPayload(values, color)),
    }),
  );
}

export function deleteSchedule(id: string) {
  return apiFetch<{ id: string; status: string }>(`/api/calendar/events/${id}`, { method: 'DELETE' });
}
