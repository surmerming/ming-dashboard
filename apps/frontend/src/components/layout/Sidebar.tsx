import { Icon } from '../Icon';
import type { IconName, PageId } from '../../types';

const workspaceNav: { id: string; label: string; icon: IconName; page?: PageId }[] = [
  { id: 'home', label: '首页', icon: 'home', page: 'home' },
  { id: 'calendar', label: '日程', icon: 'calendar', page: 'calendar' },
  { id: 'todo', label: '待办事项', icon: 'check', page: 'todo' },
  { id: 'search', label: '文件搜索', icon: 'search', page: 'search' },
  { id: 'agent', label: '办公 Agent', icon: 'agent', page: 'agent' },
  { id: 'note', label: '随手记', icon: 'pen', page: 'note' },
];

const toolboxNav: { id: string; label: string; icon: IconName; page: PageId }[] = [
  { id: 'focus', label: '番茄钟', icon: 'clock', page: 'focus' },
  { id: 'image', label: '图片处理', icon: 'image', page: 'image' },
];

type Props = {
  open: boolean;
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onPending: (label: string) => void;
};

export function Sidebar({ open, activePage, onNavigate, onPending }: Props) {
  return (
    <aside className={`sidebar${open ? ' open' : ''}`}>
      <button className="workspace-switcher" onClick={() => onNavigate('home')}>
        <span className="logo">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 19V8l8 8 8-8v11" />
          </svg>
        </span>
        <span>
          <strong>个人工作台</strong>
          <small>DeepSeek Harness</small>
        </span>
      </button>

      <nav className="navigation" aria-label="主导航">
        <div className="nav-group">
          <div className="nav-label">工作区</div>
          {workspaceNav.map((item) => (
            <button
              key={item.id}
              className={`nav-item${item.page === activePage ? ' active' : ''}`}
              onClick={() => (item.page ? onNavigate(item.page) : onPending(item.label))}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
        <div className="nav-group">
          <div className="nav-label">工具箱</div>
          {toolboxNav.map((item) => (
            <button key={item.id} className={`nav-item${item.page === activePage ? ' active' : ''}`} onClick={() => onNavigate(item.page)}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
        <div className="nav-group future-group">
          <div className="nav-label">后续模块</div>
          <button className="nav-item muted" onClick={() => onPending('自媒体 Dashboard')}>
            <Icon name="chart" />
            <span>自媒体 Dashboard</span>
          </button>
          <button className="nav-item muted" onClick={() => onPending('创作中心')}>
            <Icon name="pen" />
            <span>创作中心</span>
          </button>
          <button className="nav-item muted" onClick={() => onPending('RSS 订阅中心')}>
            <Icon name="rss" />
            <span>RSS 订阅中心</span>
          </button>
        </div>
      </nav>
    </aside>
  );
}
