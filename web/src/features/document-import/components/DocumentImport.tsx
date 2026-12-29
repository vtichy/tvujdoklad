import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { getAccountContext, subscribeAccount } from '../../../shared/account/context';
import { aiRecipient } from '../../../shared/lib/aiRecipient';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { uploadDocument } from '../api/uploadDocument';
import { Icon } from '../../../shared/ui/Icon';
import { CzechDateInput } from '../../../shared/ui/CzechDateInput';
import { calendarDateToIsoStorage, parseDateStringToCalendarDate } from '../../../shared/lib/dates';
interface Result {
  name: string;
  message: string;
  error: boolean;
}
export function DocumentImport({
  kind,
  documentType,
  enabled,
  onCloud,
  onImported,
}: {
  kind: 'issued' | 'received';
  documentType: 'invoice' | 'receipt';
  enabled: boolean;
  onCloud: () => void;
  onImported: (invoice: LedgerInvoice) => Promise<void>;
}) {
  const { aiProvider = '' } = useSyncExternalStore(subscribeAccount, getAccountContext);
  const recipient = aiRecipient(aiProvider);
  const opener = useRef<HTMLButtonElement>(null),
    picker = useRef<HTMLInputElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [files, setFiles] = useState<File[]>([]),
    [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false),
    [current, setCurrent] = useState('');
  const [dateMode, setDateMode] = useState<'document' | 'custom'>('document');
  const [date, setDate] = useState(calendarDateToIsoStorage(new Date()));
  const [drop, setDrop] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  useEffect(() => {
    if (files.length) dialog.current?.showModal();
  }, [files.length]);
  useEffect(() => () => abort.current?.abort(), []);
  function select(incoming: File[]) {
    setResults([]);
    if (incoming.length > 20) {
      setSelectionError('Najednou lze vybrat nejvýše 20 souborů.');
      return;
    }
    setSelectionError('');
    setFiles(incoming);
  }
  async function run() {
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setResults([]);
    for (const file of files) {
      if (controller.signal.aborted) break;
      setCurrent(file.name);
      try {
        const result = await uploadDocument(
          file,
          { kind, documentType, receivedDate: dateMode === 'custom' ? date : null },
          controller.signal,
        );
        await onImported(result.invoice);
        setResults((previous) => [
          ...previous,
          {
            name: file.name,
            message:
              `${result.duplicate ? 'Doklad už existuje' : 'Uloženo'}: ${result.invoice.number} · ${result.invoice.partnerName}. ${result.duplicate ? '' : 'Načtené údaje porovnejte s originálem. '}${result.warnings.join(' ')}`.trim(),
            error: false,
          },
        ]);
      } catch (cause) {
        setResults((previous) => [
          ...previous,
          {
            name: file.name,
            message:
              cause instanceof DOMException && cause.name === 'AbortError'
                ? 'Import zastaven.'
                : cause instanceof Error
                  ? cause.message
                  : 'Doklad se nepodařilo importovat. Zadejte ho ručně.',
            error: true,
          },
        ]);
      }
    }
    setCurrent('');
    setBusy(false);
    abort.current = null;
  }
  return (
    <div
      className={drop ? 'document-import document-import--active' : 'document-import'}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          setDrop(true);
        }
      }}
      onDragLeave={() => setDrop(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDrop(false);
        select(Array.from(event.dataTransfer.files));
      }}
    >
      <button ref={opener} type="button" className="btn" onClick={() => picker.current?.click()}>
        <Icon name="sparkle" size={16} />
        Importovat doklad
      </button>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        accept=".isdoc,application/pdf,image/jpeg,image/png,image/webp"
        aria-label="Doklady k importu"
        onChange={(event) => {
          select(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      {selectionError && (
        <p role="alert" className="notice error">
          {selectionError}
        </p>
      )}
      {/* On a phone the opened document hides the list with this component. A modal dialog hidden
          with the list would keep blocking the whole page, so the dialog lives in the body. */}
      {files.length > 0 &&
        createPortal(
          <dialog
            ref={dialog}
            className="import-summary-dialog"
            aria-label="Import dokladů"
            onCancel={(event) => {
              if (busy) event.preventDefault();
            }}
            onClose={() => {
              if (!busy) setFiles([]);
              // The button that opened the dialog cannot take the focus back while the list is hidden.
              if (opener.current?.offsetParent === null)
                document.getElementById('workspace-content')?.focus({ preventScroll: true });
            }}
          >
            <div className="import-summary-dialog-inner">
              <header className="import-summary-head">
                <h2>Import dokladů</h2>
              </header>
              <div className="import-summary-body">
                <p>
                  Soubory ISDOC a PDF s vloženým ISDOC se načtou v prohlížeči a nikam se
                  neodesílají.
                </p>
                {enabled ? (
                  <>
                    <p>
                      Ostatní vybrané soubory odejdou v čitelné podobě serveru provozovatele a{' '}
                      {recipient}, kde se z nich rozpoznají údaje. Ostatní doklady ani klíč k
                      evidenci se neodesílají.
                    </p>
                    <p>
                      Každý soubor se načte jako jeden doklad a uloží se do evidence i s originálem.
                      Údaje potom porovnejte s originálem.{' '}
                      <a href="/privacy#ai-import" target="_blank" rel="noreferrer">
                        Co se odesílá při AI importu
                      </a>
                    </p>
                  </>
                ) : (
                  <p>
                    Ostatní PDF a fotografie načte AI import, který je součástí předplatného.{' '}
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        dialog.current?.close();
                        onCloud();
                      }}
                    >
                      Zobrazit předplatné
                    </button>
                  </p>
                )}
                {kind === 'received' && (
                  <fieldset className="import-summary-dates" disabled={busy || results.length > 0}>
                    <legend>Datum přijetí dokladů</legend>
                    <label className="check">
                      <input
                        type="radio"
                        name="received-date"
                        checked={dateMode === 'document'}
                        onChange={() => setDateMode('document')}
                      />
                      Stejné jako datum vystavení na dokladu
                    </label>
                    <label className="check">
                      <input
                        type="radio"
                        name="received-date"
                        checked={dateMode === 'custom'}
                        onChange={() => setDateMode('custom')}
                      />
                      Jedno datum pro všechny vybrané doklady
                    </label>
                    {dateMode === 'custom' && (
                      <label>
                        Datum přijetí
                        <CzechDateInput value={date} onChange={setDate} />
                      </label>
                    )}
                  </fieldset>
                )}
                <ul className="import-summary-files" aria-label="Vybrané soubory">
                  {files.map((file, index) => (
                    <li key={index}>
                      <span>{file.name}</span>
                      <span>{Math.ceil(file.size / 1024)} kB</span>
                    </li>
                  ))}
                </ul>
                {busy && (
                  <p role="status">
                    Zpracovávám {current} · hotovo {results.length} z {files.length}
                  </p>
                )}
                {results.map((result, index) => (
                  <p
                    key={index}
                    role={result.error ? 'alert' : 'status'}
                    className={`notice ${result.error ? 'error' : 'success'}`}
                  >
                    {result.name}: {result.message}
                  </p>
                ))}
              </div>
              <div className="import-summary-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => (busy ? abort.current?.abort() : dialog.current?.close())}
                >
                  {busy ? 'Zastavit' : 'Zavřít'}
                </button>
                {!results.length && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={
                      busy || (dateMode === 'custom' && !parseDateStringToCalendarDate(date))
                    }
                    onClick={() => void run()}
                  >
                    {enabled ? 'Odeslat a importovat' : 'Importovat'}
                  </button>
                )}
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </div>
  );
}
