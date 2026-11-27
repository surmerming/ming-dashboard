import { Icon } from '../Icon';

type Props = {
  pageLabel: string;
  section?: string;
  onOpenNav: () => void;
  onOpenSettings: () => void;
};

export function Topbar({ pageLabel, section, onOpenNav, onOpenSettings }: Props) {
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
      <button className="topbar-icon" aria-label="设置" title="设置" onClick={onOpenSettings}>
        <Icon name="settings" />
      </button>
    </header>
  );
}
