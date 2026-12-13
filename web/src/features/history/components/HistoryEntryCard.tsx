import { useState } from 'react';
import type { HistoryEntry } from '@tvujdoklad/core/history';
import { downloadText } from '../../../shared/vault/downloads';
import {
  changeDifferences,
  changeTitle,
  entryTitle,
  recordFields,
} from '../model/changeDescription';
import { changeCountLabel } from '../model/timeline';

interface HistoryEntryCardProps {
  entry: HistoryEntry;
  invoiceNames: Map<string, string>;
  canRestore: boolean;
  onRestore: (entry: HistoryEntry) => void;
}

function handleDownloadExport(report: Record<string, unknown>) {
  if (typeof report.xml === 'string')
    downloadText(report.xml, `tvuj-doklad-${report.kind}.xml`, 'application/xml');
}

/** One saved change set: its title, time, field differences and a way back to it. */
export function HistoryEntryCard({
  entry,
  invoiceNames,
  canRestore,
  onRestore,
}: HistoryEntryCardProps) {
  const savedAt = new Date(entry.at);
  // A restore can touch every record; its differences are built only when someone opens them.
  const [open, setOpen] = useState(false);
  return (
    <article className="history-entry">
      <time dateTime={entry.at} title={savedAt.toLocaleString('cs-CZ')}>
        {savedAt.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}
      </time>
      <div className="history-entry-body">
        <div className="history-entry-head">
          <h3>{entryTitle(entry, invoiceNames)}</h3>
          <button className="btn" disabled={!canRestore} onClick={() => onRestore(entry)}>
            Obnovit tento stav
          </button>
        </div>
        <details
          className="history-entry-details"
          onToggle={(event) => setOpen(event.currentTarget.open)}
        >
          <summary>
            Zobrazit změny
            <span className="history-entry-count"> · {changeCountLabel(entry.changes.length)}</span>
          </summary>
          {open &&
            entry.changes.map((change, index) => (
              <section key={index}>
                <h4>{changeTitle(change, invoiceNames)}</h4>
                {change.section === 'exports' && (
                  <button
                    className="btn"
                    onClick={() =>
                      handleDownloadExport(recordFields(change.after ?? change.before))
                    }
                  >
                    Stáhnout tehdejší soubor XML
                  </button>
                )}
                <dl className="history-changes">
                  {changeDifferences(change.before, change.after).map((row, i) => (
                    <div key={i}>
                      <dt>{row.label}</dt>
                      <dd>
                        <span>{row.before}</span>
                        <span aria-hidden="true">→</span>
                        <span className="visually-hidden">nově</span>
                        <strong>{row.after}</strong>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
        </details>
      </div>
    </article>
  );
}
