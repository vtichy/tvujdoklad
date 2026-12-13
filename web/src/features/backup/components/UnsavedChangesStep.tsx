interface UnsavedChangesStepProps {
  busy: boolean;
  onSaveAndDownload: () => void;
  onDownloadWithoutChanges: () => void;
  onReturnToForm: () => void;
}

export function UnsavedChangesStep({
  busy,
  onSaveAndDownload,
  onDownloadWithoutChanges,
  onReturnToForm,
}: UnsavedChangesStepProps) {
  return (
    <div className="backup-step">
      <p>
        Záloha obsahuje jen uložená data. Ve formuláři máte rozepsané změny, které zatím uložené
        nejsou.
      </p>
      <div className="backup-choices">
        <button className="button primary large" disabled={busy} onClick={onSaveAndDownload}>
          Uložit změny a stáhnout zálohu
        </button>
        <button
          className="button secondary large"
          disabled={busy}
          onClick={onDownloadWithoutChanges}
        >
          Stáhnout bez rozepsaných změn
        </button>
      </div>
      <button className="text-button" disabled={busy} onClick={onReturnToForm}>
        Vrátit se k formuláři
      </button>
    </div>
  );
}
