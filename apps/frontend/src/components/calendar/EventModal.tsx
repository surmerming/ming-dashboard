import { useEffect } from 'react';
import { Icon } from '../Icon';
import { categoryLabels } from '../../lib/calendar';
import type { CalendarCategory, EventForm, Schedule } from '../../types';

type Props = {
  title: string;
  events: Schedule[];
  formOpen: boolean;
  editingId: string | null;
  submitting: boolean;
  form: EventForm;
  onFormChange: (form: EventForm) => void;
  onClose: () => void;
  onEdit: (event: Schedule) => void;
  onDelete: (id: string) => void;
  onSubmit: () => void;
};

export function EventModal({
  title,
  events,
  formOpen,
  editingId,
  submitting,
  form,
  onFormChange,
  onClose,
  onEdit,
  onDelete,
  onSubmit,
}: Props) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <div
      className="modal-mask"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="event-modal-title">
        <header className="modal-header">
          <h2 id="event-modal-title">{title}</h2>
          <button className="icon-button" aria-label="关闭" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="modal-body">
          <div className="day-event-list">
            {events.length ? (
              events.map((event) => (
                <div className="day-event" key={event.id}>
                  <span className={`event-color-dot ${event.color}`} />
                  <div>
                    <strong>
                      {event.start} – {event.end} {event.title}
                    </strong>
                    <small>
                      {event.place} · {categoryLabels[event.category]}
                    </small>
                  </div>
                  <button className="small-button" onClick={() => onEdit(event)}>
                    修改
                  </button>
                  <button className="small-button danger" disabled={submitting} onClick={() => onDelete(event.id)}>
                    删除
                  </button>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <Icon name="calendar" />
                <p>当天没有日程</p>
                <span>点击“新建日程”，安排一件重要的事。</span>
              </div>
            )}
          </div>
          {formOpen && (
            <div className="event-form">
              <div className="form-field">
                <label htmlFor="event-title">标题</label>
                <input
                  className="form-input"
                  id="event-title"
                  autoFocus
                  value={form.title}
                  placeholder="日程名称"
                  onChange={(event) => onFormChange({ ...form, title: event.target.value })}
                />
              </div>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="event-start">开始</label>
                  <input
                    className="form-input"
                    id="event-start"
                    type="datetime-local"
                    value={form.start}
                    onChange={(event) => onFormChange({ ...form, start: event.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="event-end">结束</label>
                  <input
                    className="form-input"
                    id="event-end"
                    type="datetime-local"
                    value={form.end}
                    onChange={(event) => onFormChange({ ...form, end: event.target.value })}
                  />
                </div>
              </div>
              <div className="form-field">
                <label htmlFor="event-place">地点</label>
                <input
                  className="form-input"
                  id="event-place"
                  value={form.place}
                  placeholder="会议室或线上链接"
                  onChange={(event) => onFormChange({ ...form, place: event.target.value })}
                />
              </div>
              <div className="form-field">
                <label htmlFor="event-note">备注</label>
                <textarea
                  className="form-input form-textarea"
                  id="event-note"
                  value={form.note}
                  placeholder="议程或准备事项"
                  onChange={(event) => onFormChange({ ...form, note: event.target.value })}
                />
              </div>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="event-category">日历</label>
                  <select
                    className="form-input"
                    id="event-category"
                    value={form.category}
                    onChange={(event) => onFormChange({ ...form, category: event.target.value as CalendarCategory })}
                  >
                    {(Object.keys(categoryLabels) as CalendarCategory[]).map((category) => (
                      <option value={category} key={category}>
                        {categoryLabels[category]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="event-repeat">重复</label>
                  <select
                    className="form-input"
                    id="event-repeat"
                    value={form.repeat}
                    onChange={(event) => onFormChange({ ...form, repeat: event.target.value })}
                  >
                    <option>不重复</option>
                    <option>每天</option>
                    <option>每周</option>
                    <option>每月</option>
                  </select>
                </div>
              </div>
              <div className="form-field">
                <label htmlFor="event-remind">提醒</label>
                <select
                  className="form-input"
                  id="event-remind"
                  value={form.remind}
                  onChange={(event) => onFormChange({ ...form, remind: event.target.value })}
                >
                  <option>开始前 15 分钟</option>
                  <option>开始前 30 分钟</option>
                  <option>不提醒</option>
                </select>
              </div>
            </div>
          )}
        </div>
        <footer className="modal-footer">
          <button className="secondary-button" onClick={onClose}>
            关闭
          </button>
          <button className="primary-button" disabled={submitting} onClick={onSubmit}>
            {submitting ? '保存中…' : editingId ? '保存修改' : formOpen ? '保存日程' : '新建日程'}
          </button>
        </footer>
      </section>
    </div>
  );
}
