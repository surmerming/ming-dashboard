import { Icon } from '../Icon';

type Props = {
  pageLabel: string;
  section?: string;
  onOpenNav: () => void;
  onOpenSettings: () => void;
  onNewConversation: () => void;
};

export function Topbar({ pageLabel, section, onOpenNav, onOpenSettings, onNewConversation }: Props) {
  return (
    <header className="topbar">
      <div className="breadcrumb">
        <button className="mobile-menu" aria-label="打开导航" onClick={onOpenNav}>
          <Icon name="menu" />
        </button>
        <span>工作台</span>
        <span className="crumb-separator">/</span>
        {section && (
          <>
            <span className="crumb-section">{section}</span>
            <span className="crumb-separator">/</span>
          </>
        )}
        <strong>{pageLabel}</strong>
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
