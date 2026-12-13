import { useState } from 'react';
import { setThemeChoice, themeChoice, type ThemeChoice } from '../lib/theme';
import { Icon, type IconName } from './Icon';

const choices: Array<[ThemeChoice, string, IconName]> = [
  ['system', 'Podle zařízení', 'system'],
  ['light', 'Světlý', 'sun'],
  ['dark', 'Tmavý', 'moon'],
];

/** Light, dark or the device setting; the choice stays on this device. */
export function ThemeToggle() {
  const [choice, setChoice] = useState(themeChoice);
  const handleChoose = (next: ThemeChoice) => {
    setThemeChoice(next);
    setChoice(next);
  };
  return (
    <div className="theme-toggle" role="group" aria-label="Vzhled aplikace">
      {choices.map(([value, label, icon]) => (
        <button
          key={value}
          type="button"
          aria-pressed={choice === value}
          aria-label={label}
          title={label}
          onClick={() => handleChoose(value)}
        >
          <Icon name={icon} size={16} />
        </button>
      ))}
    </div>
  );
}
