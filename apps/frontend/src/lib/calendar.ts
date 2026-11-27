import type { CalendarCategory, EventForm } from '../types';

export const weekDays = ['日', '一', '二', '三', '四', '五', '六'];

export const categoryLabels: Record<CalendarCategory, string> = {
  work: '工作日程',
  personal: '个人事项',
  agent: 'Agent 任务',
};

export const blankEventForm = (day: string): EventForm => ({
  title: '',
  start: `${day}T09:00`,
  end: `${day}T10:00`,
  place: '',
  note: '',
  repeat: '不重复',
  remind: '开始前 15 分钟',
  category: 'work',
});
