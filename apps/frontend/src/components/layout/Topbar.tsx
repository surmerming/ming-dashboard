import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../Icon';
import type { IconName, PageId } from '../../types';

type Destination = { page: PageId; label: string; icon: IconName };

const workspace: Destination[] = [
  { page: 'home', label: '首页', icon: 'home' },
  { page: 'calendar', label: '日程', icon: 'calendar' },
  { page: 'todo', label: '待办事项', icon: 'check' },
  { page: 'search', label: '文件搜索', icon: 'search' },
  { page: 'agent', label: '办公 Agent', icon: 'agent' },
  { page: 'note', label: '随手记', icon: 'pen' },
];

const toolbox: Destination[] = [
  { page: 'focus', label: '番茄钟', icon: 'clock' },
  { page: 'image', label: '图片处理', icon: 'image' },
  { page: 'audio', label: '音频生成', icon: 'audio' },
];
const management: Destination[] = [
  { page: 'skills', label: 'Skill 管理', icon: 'skills' },
  { page: 'services', label: '服务管理', icon: 'server' },
];

type Group = 'tools' | 'management';

type Props = {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onOpenSettings: () => void;
  onNewConversation: () => void;
};

export function Topbar({ activePage, onNavigate, onOpenSettings, onNewConversation }: Props) {
  const navId = useId();
  const navigationRef = useRef<HTMLDivElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const groupTriggers = useRef<Partial<Record<Group, HTMLButtonElement | null>>>({});
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<Group | null>(null);
  const current = [...workspace, ...toolbox, ...management].find((item) => item.page === activePage);

  useEffect(() => {
    const navigation = navigationRef.current;
    if (!navigation || (!mobileOpen && !openGroup)) return;

    function dismissOutside(event: PointerEvent) {
      if (navigation && !event.composedPath().includes(navigation)) {
        setMobileOpen(false);
        setOpenGroup(null);
      }
    }

    const ownerDocument = navigation.ownerDocument;
    ownerDocument.addEventListener('pointerdown', dismissOutside);
    return () => ownerDocument.removeEventListener('pointerdown', dismissOutside);
  }, [mobileOpen, openGroup]);

  function closeNavigation() {
    setMobileOpen(false);
    setOpenGroup(null);
  }

  function selectDestination(item: Destination) {
    if (mobileOpen) mobileTrigger.current?.focus();
    else if (openGroup) groupTriggers.current[openGroup]?.focus();
    closeNavigation();
    onNavigate(item.page);
  }

  function renderDestination(item: Destination) {
    const active = item.page === activePage;
    return (
      <button
        key={item.page}
        className={`nav-item${active ? ' active' : ''}`}
        aria-current={active ? 'page' : undefined}
        onClick={() => selectDestination(item)}
      >
        <Icon name={item.icon} />
        <span>{item.label}</span>
      </button>
    );
  }

  return (
    <header className="topbar">
      <button className="workspace-switcher" aria-label="个人工作台首页" onClick={() => selectDestination(workspace[0])}>
        <span className="logo">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 19V8l8 8 8-8v11" />
          </svg>
        </span>
        <strong>个人工作台</strong>
      </button>

      <div
        ref={navigationRef}
        className="topbar-navigation"
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeNavigation();
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          if (openGroup) {
            setOpenGroup(null);
            groupTriggers.current[openGroup]?.focus();
          } else if (mobileOpen) {
            closeNavigation();
            mobileTrigger.current?.focus();
          } else {
            return;
          }
          event.stopPropagation();
        }}
      >
        <button
          ref={mobileTrigger}
          className="topbar-menu-toggle nav-item"
          aria-label={current ? `主导航，当前页面：${current.label}` : '主导航'}
          aria-expanded={mobileOpen}
          aria-controls={navId}
          onClick={() => {
            setMobileOpen(!mobileOpen);
            setOpenGroup(null);
          }}
        >
          <Icon name="menu" />
          <span>{current?.label}</span>
        </button>
        <nav id={navId} className={`top-navigation${mobileOpen ? ' open' : ''}`} aria-label="主导航">
          {workspace.map(renderDestination)}
          {(
            [
              { id: 'tools', label: '工具箱', items: toolbox },
              { id: 'management', label: '管理', items: management },
            ] satisfies { id: Group; label: string; items: Destination[] }[]
          ).map(({ id, label, items }) => {
            const expanded = openGroup === id;
            const active = items?.some((item) => item.page === activePage);
            return (
              <div className="top-nav-group" key={id}>
                <button
                  ref={(button) => {
                    groupTriggers.current[id] = button;
                  }}
                  className={`nav-item${active ? ' active' : ''}`}
                  aria-expanded={expanded}
                  aria-controls={`${navId}-${id}`}
                  onClick={() => setOpenGroup(expanded ? null : id)}
                >
                  <span>{label}</span>
                  <span className="nav-chevron" aria-hidden="true" />
                </button>
                <div className="top-nav-dropdown" id={`${navId}-${id}`} hidden={!expanded}>
                  {items.map(renderDestination)}
                </div>
              </div>
            );
          })}
        </nav>
      </div>

      <div className="topbar-actions">
        <button className="topbar-icon" aria-label="新对话" title="新对话" onClick={onNewConversation}>
          <Icon name="plus" />
        </button>
        <button className="topbar-icon" aria-label="设置" title="设置" onClick={onOpenSettings}>
          <Icon name="settings" />
        </button>
      </div>
    </header>
  );
}
