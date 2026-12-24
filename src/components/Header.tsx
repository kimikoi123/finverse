import { ArrowLeft, Settings, Eye, EyeOff, Plus } from 'lucide-react';
import BottomTabBar, { type NavigationProps } from './BottomTabBar';
import Brand from './Brand';

interface HeaderProps extends NavigationProps {
  onBack: () => void;
  onOpenSettings: () => void;
  onAdd: () => void;
  settingsOpen: boolean;
  backLabel?: string;
  privacyMode: boolean;
  onTogglePrivacy: () => void;
}

export default function Header({
  onBack,
  onOpenSettings,
  onAdd,
  settingsOpen,
  backLabel,
  privacyMode,
  onTogglePrivacy,
  ...tabs
}: HeaderProps) {
  const privacyLabel = privacyMode ? 'Show balances' : 'Hide balances';
  return (
    <header className="app-header">
      <div className="shell-bar">
        {backLabel ? (
          <div className="flex gap-1 items-center min-w-0">
            <button onClick={onBack} aria-label="Go back" className="icon-btn">
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-lg font-bold truncate">{backLabel}</h1>
          </div>
        ) : (
          <Brand />
        )}
        {!settingsOpen && <BottomTabBar {...tabs} />}
        <div className="flex items-center shrink-0">
          <button className="icon-btn" onClick={onTogglePrivacy} aria-label={privacyLabel} title={privacyLabel}>
            {privacyMode ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
          {!backLabel && (
            <button className="icon-btn" onClick={onOpenSettings} aria-label="Settings" title="Settings">
              <Settings size={19} />
            </button>
          )}
          {!settingsOpen && (
            <button className="primary-btn nav-add" onClick={onAdd} aria-label="Add new" title="Add new">
              <Plus size={20} strokeWidth={2.5} />
              <span>Add new</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
