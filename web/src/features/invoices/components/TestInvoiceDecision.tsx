import { useEffect, useRef } from 'react';

interface TestInvoiceDecisionProps {
  onProfile: () => void;
  onContinue: () => void;
  onClose: () => void;
}

/** Asks before a PDF is made from an issuer profile that still holds test data. */
export function TestInvoiceDecision({ onProfile, onContinue, onClose }: TestInvoiceDecisionProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    dialog.current?.showModal();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="archive-decision"
      aria-labelledby="test-invoice-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="test-invoice-title">Faktura obsahuje testovací údaje</h2>
      <p>
        Profil vystavitele obsahuje smyšlené údaje. Pro skutečnou fakturu nejprve doplňte své údaje.
        Pokračováním stáhnete viditelně označený testovací doklad, který neslouží k úhradě.
      </p>
      <div className="inline-controls">
        <button className="button primary" onClick={onProfile}>
          Upravit moje údaje
        </button>
        <button className="button secondary" onClick={onContinue}>
          Stáhnout testovací fakturu
        </button>
        <button className="text-button" onClick={onClose}>
          Zavřít
        </button>
      </div>
    </dialog>
  );
}
