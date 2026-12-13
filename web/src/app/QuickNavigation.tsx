import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../shared/ui/Icon';
import { matchingCommands, type Command } from './commands';

interface QuickNavigationProps {
  commands: Command[];
  onClose: () => void;
}

/** Ctrl/Cmd K: type a few letters of a section or action and press Enter. */
export function QuickNavigation({ commands, onClose }: QuickNavigationProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const matches = useMemo(() => matchingCommands(commands, query), [commands, query]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => (index + step + matches.length) % Math.max(matches.length, 1));
    }
    if (event.key === 'Enter' && matches[active]) {
      event.preventDefault();
      matches[active].run();
    }
  };

  return (
    <dialog
      ref={dialog}
      className="command-menu"
      aria-label="Rychlá navigace"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="command-menu-inner" onKeyDown={handleKeyDown}>
        <label className="command-search">
          <Icon name="search" />
          <span className="visually-hidden">Přejít na</span>
          <input
            type="text"
            autoFocus
            placeholder="Kam chcete přejít?"
            value={query}
            aria-controls="command-results"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
          />
          <kbd>Esc</kbd>
        </label>
        <div id="command-results" className="command-results">
          {matches.map((command, index) => (
            <button
              key={command.id}
              type="button"
              className={index === active ? 'active' : undefined}
              onPointerMove={() => setActive(index)}
              onClick={command.run}
            >
              <span>{command.label}</span>
              {command.group && <small>{command.group}</small>}
            </button>
          ))}
          {matches.length === 0 && <p>Nic takového tu není. Zkuste jiný název.</p>}
        </div>
      </div>
    </dialog>
  );
}
