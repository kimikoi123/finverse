import { Home, Wallet, ClipboardList, Clock, Sparkles } from 'lucide-react';

export type TabId = 'home' | 'quests' | 'wallet' | 'plan' | 'history';

export interface NavigationProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  rewards: number;
}

const tabs = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'quests', label: 'Quests', icon: Sparkles },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
  { id: 'plan', label: 'Plan', icon: ClipboardList },
  { id: 'history', label: 'History', icon: Clock },
] as const;

export default function BottomTabBar({ activeTab, onTabChange, rewards }: NavigationProps) {
  return (
    <nav className="tabs" aria-label="Main">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button key={id} onClick={() => onTabChange(id)} aria-current={activeTab === id ? 'page' : undefined}>
          <Icon size={19} />
          {label}
          {id === 'quests' && rewards > 0 && <i aria-hidden="true" title={rewards + ' rewards available'} />}
        </button>
      ))}
    </nav>
  );
}
