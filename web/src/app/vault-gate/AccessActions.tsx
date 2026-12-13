interface AccessActionsProps {
  canReturn: boolean;
  restoring: boolean;
  busy: boolean;
  onBackToEvidence: () => void;
  onShowRestore: () => void;
  onOpenCloud: () => void;
}

export function AccessActions({
  canReturn,
  restoring,
  busy,
  onBackToEvidence,
  onShowRestore,
  onOpenCloud,
}: AccessActionsProps) {
  return (
    <nav className="access-actions" aria-label="Další možnosti přístupu">
      {canReturn && restoring && (
        <button className="text-button" disabled={busy} onClick={onBackToEvidence}>
          Zpět do evidence
        </button>
      )}
      {!restoring && (
        <button className="text-button" disabled={busy} onClick={onShowRestore}>
          Načíst zálohu
        </button>
      )}
      <button className="text-button" disabled={busy} onClick={onOpenCloud}>
        Používat cloud
      </button>
    </nav>
  );
}
