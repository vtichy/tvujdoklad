import { useEffect, useRef } from 'react';

interface ArchiveDecisionProps {
  onDecision: (approved: boolean) => void;
}

export function ArchiveDecision({ onDecision }: ArchiveDecisionProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="archive-decision"
      aria-labelledby="archive-decision-title"
      aria-describedby="archive-decision-effect"
      onCancel={(event) => {
        event.preventDefault();
        onDecision(false);
      }}
    >
      <h2 id="archive-decision-title">Nahradit evidenci v prohlížeči?</h2>
      <p id="archive-decision-effect">
        Záloha nahradí evidenci, kterou teď máte v prohlížeči, včetně příloh a rozepsaných změn. Co
        v záloze není, ztratíte. Pokud chcete dosavadní evidenci uchovat, nejprve stáhněte její
        zálohu.
      </p>
      <div className="inline-controls">
        <button
          type="button"
          className="button secondary"
          autoFocus
          onClick={() => onDecision(false)}
        >
          Ponechat dosavadní evidenci
        </button>
        <button type="button" className="button danger" onClick={() => onDecision(true)}>
          Nahradit evidenci
        </button>
      </div>
    </dialog>
  );
}
