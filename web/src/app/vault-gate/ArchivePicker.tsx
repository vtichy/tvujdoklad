import { useRef } from 'react';
import { Icon } from '../../shared/ui/Icon';

interface ArchivePickerProps {
  fileName: string;
  busy: boolean;
  onSelect: (file: File) => void;
}

export function ArchivePicker({ fileName, busy, onSelect }: ArchivePickerProps) {
  const archiveInput = useRef<HTMLInputElement>(null);
  return (
    <section className="archive-picker" aria-label="Výběr archivu">
      <div className="archive-picker-file">
        <span className="archive-picker-icon" aria-hidden="true">
          <Icon name="archive" size={20} />
        </span>
        <div>
          <strong>{fileName || 'Archiv ze zařízení'}</strong>
          <p role="status">
            {fileName
              ? 'Archiv je vybraný. Zadejte jeho heslo.'
              : 'Vyberte soubor s příponou .vault.'}
          </p>
        </div>
      </div>
      <button
        type="button"
        className="button secondary"
        disabled={busy}
        onClick={() => archiveInput.current?.click()}
      >
        {fileName ? 'Vybrat jiný archiv' : 'Vybrat archiv'}
      </button>
      <input
        ref={archiveInput}
        hidden
        aria-label="Šifrovaná záloha .vault"
        disabled={busy}
        type="file"
        accept=".vault,.sqlite,application/vnd.sqlite3"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          onSelect(file);
        }}
      />
    </section>
  );
}
