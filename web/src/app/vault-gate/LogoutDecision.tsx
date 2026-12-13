import { useEffect, useRef } from 'react';

interface LogoutDecisionProps {
  onDecision: (discard: boolean) => void;
}

export function LogoutDecision({ onDecision }: LogoutDecisionProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="archive-decision"
      aria-label="Rozepsané změny nejsou uložené"
      onCancel={(event) => {
        event.preventDefault();
        onDecision(false);
      }}
    >
      <h2>Rozepsané změny nejsou uložené</h2>
      <p>Rozepsané změny se nepodařilo uložit. Když se teď odhlásíte, ztratíte je.</p>
      <div className="inline-controls">
        <button className="button primary" autoFocus onClick={() => onDecision(false)}>
          Zůstat v evidenci
        </button>
        <button className="button danger" onClick={() => onDecision(true)}>
          Odhlásit bez uložení
        </button>
      </div>
    </dialog>
  );
}
