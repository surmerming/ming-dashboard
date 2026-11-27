import { useMemo, useState } from 'react';
import { Icon } from '../Icon';
import { EventModal } from './EventModal';
import { blankEventForm, categoryLabels, weekDays } from '../../lib/calendar';
import { dateKey, pad } from '../../lib/date';
import type { CalendarCategory, EventForm, Schedule, ScheduleValues } from '../../types';

type Props = {
  now: Date;
  schedules: Schedule[];
  onAddSchedule: (values: ScheduleValues) => Promise<boolean>;
  onUpdateSchedule: (id: string, values: ScheduleValues) => Promise<boolean>;
  onDeleteSchedule: (id: string) => Promise<boolean>;
  showToast: (message: string) => void;
};

export function CalendarPage({ now, schedules, onAddSchedule, onUpdateSchedule, onDeleteSchedule, showToast }: Props) {
  const today = dateKey(now);
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [filters, setFilters] = useState<Record<CalendarCategory, boolean>>({ work: true, personal: true, agent: true });
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState<EventForm>(() => blankEventForm(today));

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthCells = useMemo<(string | null)[]>(() => {
    const leadingBlanks = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();
    return [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...Array.from({ length: days }, (_, index) => `${year}-${pad(month + 1)}-${pad(index + 1)}`),
    ];
  }, [year, month]);
  const miniWeeks = useMemo(() => {
    const cells = [...monthCells];
    while (cells.length % 7) cells.push(null);
    return Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
  }, [monthCells]);

  const activeDayDate = activeDay ? new Date(`${activeDay}T00:00:00`) : null;
  const activeDayTitle = activeDayDate
    ? `${activeDayDate.getMonth() + 1} 月 ${activeDayDate.getDate()} 日 · 星期${weekDays[activeDayDate.getDay()]}`
    : '';
  const activeDayEvents = activeDay
    ? schedules.filter((event) => event.date === activeDay).sort((a, b) => a.start.localeCompare(b.start))
    : [];

  function shiftMonth(amount: number) {
    setCursor(new Date(year, month + amount, 1));
  }

  function openDay(day: string, showForm = false) {
    setActiveDay(day);
    setEditingId(null);
    setForm(blankEventForm(day));
    setFormOpen(showForm);
  }

  function closeModal() {
    setActiveDay(null);
    setEditingId(null);
    setFormOpen(false);
  }

  function editEvent(event: Schedule) {
    setEditingId(event.id);
    setForm({
      title: event.title,
      start: `${event.date}T${event.start}`,
      end: `${event.date}T${event.end}`,
      place: event.place,
      note: event.note,
      repeat: event.repeat,
      remind: event.remind,
      category: event.category,
    });
    setFormOpen(true);
  }

  async function deleteEvent(id: string) {
    setSubmitting(true);
    try {
      if (!(await onDeleteSchedule(id))) return;
      setEditingId(null);
      setFormOpen(false);
      showToast('日程已删除');
    } finally {
      setSubmitting(false);
    }
  }

  async function saveEvent() {
    if (!formOpen) {
      setForm(blankEventForm(activeDay ?? today));
      setEditingId(null);
      setFormOpen(true);
      return;
    }
    const title = form.title.trim();
    if (!title) {
      showToast('请填写日程标题');
      return;
    }
    if (!form.start || !form.end) {
      showToast('请选择开始和结束时间');
      return;
    }
    if (form.end <= form.start) {
      showToast('结束时间需要晚于开始时间');
      return;
    }
    const values: ScheduleValues = {
      date: form.start.slice(0, 10),
      start: form.start.slice(11, 16),
      end: form.end.slice(11, 16),
      title,
      place: form.place.trim() || '未填写地点',
      note: form.note,
      repeat: form.repeat,
      remind: form.remind,
      category: form.category,
    };
    setSubmitting(true);
    try {
      const saved = editingId ? await onUpdateSchedule(editingId, values) : await onAddSchedule(values);
      if (!saved) return;
      showToast(editingId ? '日程已更新' : '日程已创建');
      setActiveDay(values.date);
      setCursor(new Date(Number(values.date.slice(0, 4)), Number(values.date.slice(5, 7)) - 1, 1));
      setFormOpen(false);
      setEditingId(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="calendar-page">
      <div className="calendar-toolbar">
        <div className="calendar-toolbar-left">
          <span className="calendar-wordmark">日程</span>
          <button className="today-button" onClick={() => setCursor(new Date(now.getFullYear(), now.getMonth(), 1))}>
            今天
          </button>
          <button className="calendar-icon-button" aria-label="上个月" onClick={() => shiftMonth(-1)}>
            <Icon name="left" small />
          </button>
          <button className="calendar-icon-button" aria-label="下个月" onClick={() => shiftMonth(1)}>
            <Icon name="right" small />
          </button>
          <h1>
            {year} 年 {month + 1} 月
          </h1>
        </div>
        <button className="view-button" onClick={() => showToast('当前为月视图')}>
          月<Icon name="down" small />
        </button>
      </div>
      <div className="calendar-body">
        <aside className="calendar-rail card">
          <button className="create-event-button" onClick={() => openDay(today)}>
            <Icon name="plus" />
            创建
          </button>
          <table className="mini-calendar">
            <thead>
              <tr>
                {weekDays.map((day) => (
                  <th key={day}>{day}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {miniWeeks.map((week, index) => (
                <tr key={index}>
                  {week.map((day, dayIndex) => (
                    <td key={dayIndex}>
                      {day && (
                        <button className={day === today ? 'today' : ''} onClick={() => openDay(day)} aria-label={day}>
                          {Number(day.slice(-2))}
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="calendar-filters">
            <h2>我的日历</h2>
            {(Object.keys(categoryLabels) as CalendarCategory[]).map((category) => (
              <label key={category}>
                <input
                  type="checkbox"
                  checked={filters[category]}
                  onChange={() => setFilters((current) => ({ ...current, [category]: !current[category] }))}
                />
                <span>{categoryLabels[category]}</span>
              </label>
            ))}
          </div>
        </aside>
        <div className="calendar-main">
          <div className="calendar-weekdays">
            {weekDays.map((day) => (
              <div key={day}>{day}</div>
            ))}
          </div>
          <div className="calendar-grid">
            {monthCells.map((day, index) => {
              if (!day) return <div className="calendar-cell blank" key={`blank-${index}`} />;
              const dayEvents = schedules.filter((event) => event.date === day && filters[event.category]);
              return (
                <div
                  className={`calendar-cell${day === today ? ' today' : ''}`}
                  key={day}
                  role="button"
                  tabIndex={0}
                  aria-label={`${day}，${dayEvents.length} 项日程`}
                  onClick={() => openDay(day)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') openDay(day);
                  }}
                >
                  <span className="calendar-day-number">{Number(day.slice(-2))}</span>
                  {dayEvents.slice(0, 3).map((event) => (
                    <button
                      className={`event-chip ${event.color}`}
                      key={event.id}
                      title={`${event.start} ${event.title}`}
                      onClick={(clickEvent) => {
                        clickEvent.stopPropagation();
                        openDay(day);
                      }}
                    >
                      {event.start} {event.title}
                    </button>
                  ))}
                  {dayEvents.length > 3 && <span className="more-events">还有 {dayEvents.length - 3} 项</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {activeDay && (
        <EventModal
          title={activeDayTitle}
          events={activeDayEvents}
          formOpen={formOpen}
          editingId={editingId}
          submitting={submitting}
          form={form}
          onFormChange={setForm}
          onClose={closeModal}
          onEdit={editEvent}
          onDelete={deleteEvent}
          onSubmit={saveEvent}
        />
      )}
    </section>
  );
}
