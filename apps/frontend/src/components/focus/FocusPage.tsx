import { Icon } from '../Icon';
import { formatTimer } from '../../lib/date';
import { FOCUS_DURATIONS, type useFocusTimer } from '../../hooks/useFocusTimer';

const RADIUS = 108;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const TICKS = Array.from({ length: 60 }, (_, index) => {
  const angle = (index / 60) * Math.PI * 2 - Math.PI / 2;
  const major = index % 5 === 0;
  const inner = major ? 112 : 114;
  return {
    key: index,
    major,
    x1: 120 + Math.cos(angle) * inner,
    y1: 120 + Math.sin(angle) * inner,
    x2: 120 + Math.cos(angle) * 117,
    y2: 120 + Math.sin(angle) * 117,
  };
});

type Props = {
  timer: ReturnType<typeof useFocusTimer>;
  onToggle: () => void;
};

export function FocusPage({ timer, onToggle }: Props) {
  const { minutes, seconds, running, sessions, task, setTask, selectDuration } = timer;
  const total = minutes * 60;
  const remaining = total > 0 ? seconds / total : 0;
  const started = seconds < total;
  const buttonLabel = running ? '暂停专注' : started ? '继续专注' : '开始专注';
  const status = running ? '专注中，完成后将计入今日专注次数' : sessions > 0 ? `今天已完成 ${sessions} 次专注` : '今天还没有完成专注';

  return (
    <div className="focus-page">
      <div className="page-heading">
        <div>
          <h1>番茄钟</h1>
          <p>工具箱 · 用一段不被打扰的时间，专注完成一件事。</p>
        </div>
      </div>

      <section className="focus-card" aria-label="番茄钟专注计时">
        <header className="focus-card-head">
          <div className="focus-card-title">
            <span className="focus-card-icon">
              <Icon name="clock" small />
            </span>
            专注计时
          </div>
          <span className="focus-card-badge">工具箱 · 番茄钟</span>
        </header>

        <div className="focus-ring">
          <svg viewBox="0 0 240 240" aria-hidden="true">
            <defs>
              <linearGradient id="focusRingArc" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#8ebcff" />
                <stop offset="55%" stopColor="#4c8dff" />
                <stop offset="100%" stopColor="#2f6fe0" />
              </linearGradient>
            </defs>
            <circle className="focus-ring-track" cx="120" cy="120" r={RADIUS} />
            {TICKS.map((tick) => (
              <line
                key={tick.key}
                className={`focus-ring-tick${tick.major ? ' major' : ''}`}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
              />
            ))}
            <circle
              className="focus-ring-progress"
              cx="120"
              cy="120"
              r={RADIUS}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - remaining)}
              transform="rotate(-90 120 120)"
            />
          </svg>
          <div className="focus-ring-content">
            <div className="focus-time">{formatTimer(seconds)}</div>
            <div className="focus-unit">{minutes} 分钟</div>
          </div>
        </div>

        <div className="focus-durations" role="group" aria-label="选择专注时长">
          {FOCUS_DURATIONS.map((value) => (
            <button
              key={value}
              type="button"
              className={`focus-duration${value === minutes ? ' active' : ''}`}
              aria-pressed={value === minutes}
              onClick={() => selectDuration(value)}
            >
              {value} 分
            </button>
          ))}
        </div>

        <input
          className="focus-task"
          value={task}
          maxLength={40}
          placeholder="专注于...（可选）"
          aria-label="专注任务名称"
          onChange={(event) => setTask(event.target.value)}
        />

        <button type="button" className="focus-start" onClick={onToggle}>
          <Icon name={running ? 'pause' : 'play'} small />
          {buttonLabel}
        </button>

        <p className="focus-status" aria-live="polite">
          {status}
        </p>
      </section>

      <p className="focus-hint">选择时长、填写任务名称后点击开始，暂停可随时继续，完成后会提醒并计入今日专注次数。</p>
    </div>
  );
}
