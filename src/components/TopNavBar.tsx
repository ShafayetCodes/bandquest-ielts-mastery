import { BookOpen, ChartNoAxesColumn, ClipboardCheck, Cloud, Flame, Heart, Mic } from 'lucide-react';
import type { NavTab } from '../types/ielts';
import { PWAInstallButton } from './PWAInstallButton';

interface TopNavBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenBackup: () => void;
  signedInName?: string | null;
  streak: number;
  hearts: number;
}

const NAV_ITEMS = [
  { id: 'learn', label: 'Learn', icon: BookOpen },
  { id: 'mocks', label: 'Mock tests', icon: ClipboardCheck },
  { id: 'speaking', label: 'Speaking', icon: Mic },
  { id: 'analytics', label: 'Progress', icon: ChartNoAxesColumn },
] as const;

export function TopNavBar({
  activeTab,
  onSelectTab,
  onOpenBackup,
  signedInName,
  streak,
  hearts,
}: TopNavBarProps) {
  return (
    <header className="masthead">
      <div className="shell topbar">
        <button type="button" onClick={() => onSelectTab('learn')} className="brand">
          <img src="/icon.svg" alt="" width="36" height="36" />
          <span>
            Band<span>Quest</span>
          </span>
        </button>
        <nav aria-label="Main navigation" className="app-nav">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              onClick={() => onSelectTab(id)}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon size={20} strokeWidth={2.4} aria-hidden="true" /> {label}
            </button>
          ))}
        </nav>
        <div className="utilities">
          <span className="stat text-orange-700" title={`${streak}-day streak`}>
            <Flame size={21} fill="#ff993f" stroke="#ec661e" aria-hidden="true" />
            {streak}
            <span className="sr-only"> day streak</span>
          </span>
          <span className="stat text-rose-700" title={`${hearts} hearts`}>
            <Heart size={20} fill="#ff617b" stroke="#e83d62" aria-hidden="true" />
            {hearts}
            <span className="sr-only"> hearts</span>
          </span>
          <PWAInstallButton />
          <button
            type="button"
            className="utility-button"
            onClick={onOpenBackup}
            aria-label={signedInName ? `Save & sync as ${signedInName}` : 'Save & sync'}
            title="Save & sync"
          >
            <Cloud size={20} aria-hidden="true" />
            <span>{signedInName || 'Save & sync'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
