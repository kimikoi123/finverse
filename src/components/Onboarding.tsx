import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Moon,
  Sun,
  UserRound,
  Coins,
  Sparkles,
} from 'lucide-react';
import { CURRENCIES } from '../utils/currencies';
import PairEntryScreen from '../features/sync/PairEntryScreen';
import type { Companion, UserPreferences, ThemePreference } from '../types';
import CompanionPicker from './CompanionPicker';
import { companions } from '../utils/companions';
import Brand from './Brand';

export type Setup = Pick<UserPreferences, 'displayName' | 'defaultCurrency' | 'theme' | 'companion'>;

const themes = [
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'system', label: 'System', Icon: Monitor },
] as const;

export default function Onboarding({ onComplete }: { onComplete: (prefs: Setup) => void }) {
  const [displayName, setDisplayName] = useState('');
  const [defaultCurrency, setCurrency] = useState('PHP');
  const [theme, setTheme] = useState<ThemePreference>('dark');
  const [showPairEntry, setShowPairEntry] = useState(false);
  const [companion, setCompanion] = useState<Companion>('ren');
  const { name, role, quote, icon: RoleIcon } = companions[companion];

  function cycle(direction: number) {
    const choices = Object.values(companions);
    const current = choices.findIndex((c) => c.id === companion);
    setCompanion(choices[(current + direction + choices.length) % choices.length]!.id);
  }

  return (
    <div className="setup dark">
      <div className="setup-scene">
        <Brand />
        <img className={'setup-hero ' + companion} key={companion} src={'/art/' + companion + '.webp'} alt="" />
        <div className="hero-caption" aria-live="polite">
          <div className="flex items-center gap-3">
            <strong>{name}</strong>
            <span className="hero-role">
              <RoleIcon size={16} />
              The {role}
            </span>
          </div>
          <p>“{quote}”</p>
          <div className="hero-switch">
            <button aria-label="Previous companion" onClick={() => cycle(-1)}>
              <ChevronLeft size={19} />
            </button>
            {Object.keys(companions).map((id) => (
              <i key={id} className={id === companion ? 'current' : ''} />
            ))}
            <button aria-label="Next companion" onClick={() => cycle(1)}>
              <ChevronRight size={19} />
            </button>
          </div>
        </div>
      </div>
      <form
        className="setup-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (displayName.trim())
            onComplete({ displayName: displayName.trim(), defaultCurrency, theme, companion });
        }}
      >
        <div className="intro">
          <div className="eyebrow">
            <Sparkles size={16} /> Player setup
          </div>
          <h1>Choose your companion</h1>
          <p>Team up to track spending, complete quests and reach your savings goals.</p>
        </div>
        <CompanionPicker selected={companion} onSelect={setCompanion} />
        <div className="setup-fields">
          <label htmlFor="onboarding-name">
            Display name
            <span className="field">
              <UserRound />
              <input
                id="onboarding-name"
                required
                pattern=".*\S.*"
                title="Enter your name"
                placeholder="Enter your name"
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </span>
          </label>
          <label htmlFor="onboarding-currency">
            Currency
            <span className="field">
              <Coins />
              <select
                id="onboarding-currency"
                value={defaultCurrency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {Object.entries(CURRENCIES).map(([code, config]) => (
                  <option key={code} value={code}>
                    {code} ({config.symbol})
                  </option>
                ))}
              </select>
              <ChevronDown className="chevron" />
            </span>
          </label>
        </div>
        <fieldset>
          <legend>Theme</legend>
          <div className="theme-options">
            {themes.map(({ value, label, Icon }) => (
              <button key={value} type="button" aria-pressed={theme === value} onClick={() => setTheme(value)}>
                <Icon size={17} />
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="start-button">
          Start adventure <ArrowRight size={20} />
        </button>
        <p className="setup-footer">
          Already using Finverse?{' '}
          <button type="button" onClick={() => setShowPairEntry(true)}>
            Pair a device
          </button>
        </p>
      </form>
      {showPairEntry && <PairEntryScreen onClose={() => setShowPairEntry(false)} />}
    </div>
  );
}
