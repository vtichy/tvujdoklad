import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

const margin = 12;

/**
 * A small button that opens an explanation beside the thing it explains. The text is in the
 * page only while open, so it never competes with the visible copy.
 */
export function Hint({ label = 'Vysvětlení', children }: { label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const element = bubble.current;
    const anchor = button.current;
    if (!open || !element || !anchor) return;
    // The top layer keeps the bubble above dialogs and outside clipping containers.
    if (typeof element.showPopover === 'function') element.showPopover();
    const rect = anchor.getBoundingClientRect();
    const left = rect.left + rect.width / 2 - element.offsetWidth / 2;
    const below = rect.bottom + 8;
    const fitsBelow = below + element.offsetHeight <= window.innerHeight - margin;
    element.style.left = `${Math.max(margin, Math.min(left, window.innerWidth - element.offsetWidth - margin))}px`;
    element.style.top = `${fitsBelow ? below : Math.max(margin, rect.top - element.offsetHeight - 8)}px`;

    const handlePointer = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!element.contains(event.target) && !anchor.contains(event.target)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      anchor.focus();
    };
    const handleMove = () => setOpen(false);
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey, true);
    window.addEventListener('resize', handleMove);
    window.addEventListener('scroll', handleMove, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('resize', handleMove);
      window.removeEventListener('scroll', handleMove, true);
    };
  }, [open]);

  return (
    <span className="hint">
      <button
        ref={button}
        type="button"
        className="hint-button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(event) => {
          event.preventDefault();
          setOpen((value) => !value);
        }}
      >
        <Icon name="info" size={15} />
      </button>
      {open && (
        <span ref={bubble} id={id} role="note" popover="manual" className="hint-bubble">
          {children}
        </span>
      )}
    </span>
  );
}
