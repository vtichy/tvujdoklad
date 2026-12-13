import { useMemo } from 'react';
import { useHistory } from '../hooks/useHistory';
import { historyDays } from '../model/timeline';
import { HistoryEntryCard } from './HistoryEntryCard';

export function HistoryPanel() {
  const history = useHistory();
  return (
    <section className="history page-narrow">
      <h1 className="page-title">Historie změn</h1>
      <p className="page-lead">
        Každé uložení se zapisuje do historie. Změny si tu prohlédnete a evidenci můžete vrátit do
        dřívějšího stavu.
      </p>
      {history.error && (
        <p role="alert" className="notice error history-message">
          {history.error}
          <button className="btn" onClick={history.handleReload}>
            Zkusit načíst znovu
          </button>
        </p>
      )}
      {history.message && (
        <p role="status" className="notice success history-message">
          {history.message}
        </p>
      )}
      <HistoryEntries history={history} />
    </section>
  );
}

function HistoryEntries({ history }: { history: ReturnType<typeof useHistory> }) {
  const { visibleEntries } = history;
  const days = useMemo(() => historyDays(visibleEntries, new Date()), [visibleEntries]);
  if (history.loading)
    return (
      <p role="status" className="history-loading">
        Načítám historii změn…
      </p>
    );
  if (history.error && history.empty) return null;
  if (history.empty)
    return (
      <div className="empty-state history-empty">
        <strong>Historie je zatím prázdná</strong>
        <p>Objeví se v ní každá uložená změna, například nová faktura nebo zapsaná úhrada.</p>
      </div>
    );
  return (
    <>
      <div className="history-timeline">
        {days.map((day) => (
          <section key={day.day} className="history-day" aria-label={day.label}>
            <h2>{day.label}</h2>
            {day.entries.map((entry) => (
              <HistoryEntryCard
                key={entry.id}
                entry={entry}
                invoiceNames={history.invoiceNames}
                canRestore={!history.busy && entry.id !== history.latestEntryId}
                onRestore={history.handleRestoreEntry}
              />
            ))}
          </section>
        ))}
      </div>
      <div className="history-footer">
        {history.hasOlder && (
          <button className="btn" onClick={history.handleShowOlder}>
            Zobrazit starší změny
          </button>
        )}
        <button className="btn" disabled={history.busy} onClick={history.handleRestoreInitial}>
          Obnovit počáteční stav
        </button>
      </div>
    </>
  );
}
