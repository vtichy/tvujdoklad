import { useCallback, useEffect, useMemo, useState } from 'react';
import type { HistoryEntry } from '@tvujdoklad/core/history';
import { localMessage } from '../../../shared/api/messages';
import { vaultSession } from '../../../shared/vault/session';
import { invoiceNamesById } from '../model/changeDescription';

/** The recorded history of the evidence and restoring it to an earlier version. */
export function useHistory() {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState('');
  const [invoiceNames, setInvoiceNames] = useState(new Map<string, string>());
  const [limit, setLimit] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const refresh = useCallback(async () => {
    const snapshot = await vaultSession.snapshot();
    setInvoiceNames(invoiceNamesById(snapshot.data.history, snapshot.data.invoices));
    setHistory(snapshot.data.history);
    setRevision(snapshot.envelope.revision);
    setLoading(false);
    setError('');
  }, []);
  useEffect(() => {
    void refresh().catch((cause) => {
      setError(localMessage(cause));
      setLoading(false);
    });
    const changed = () => {
      void refresh().catch((cause) => {
        setError(localMessage(cause));
        setLoading(false);
      });
    };
    window.addEventListener('dock:changed', changed);
    return () => window.removeEventListener('dock:changed', changed);
  }, [refresh]);

  const visibleEntries = useMemo(() => history.slice(-limit).reverse(), [history, limit]);

  function handleReload() {
    setLoading(true);
    void refresh().catch((cause) => {
      setError(localMessage(cause));
      setLoading(false);
    });
  }

  async function restore(id: string, label: string) {
    if (
      !confirm(
        `Vrátit celou evidenci do stavu ${label}? Změní se doklady, kontakty, úhrady i profil. Pozdější změny zůstanou v historii a můžete se k nim vrátit.`,
      )
    )
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await vaultSession.restoreVersion(id, revision);
      await refresh();
      setMessage(
        'Evidence je vrácená do zvoleného stavu. I tento krok můžete v historii vzít zpět.',
      );
    } catch (cause) {
      setError(localMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function handleRestoreEntry(entry: HistoryEntry) {
    void restore(entry.id, new Date(entry.at).toLocaleString('cs-CZ'));
  }

  function handleRestoreInitial() {
    void restore('initial', 'před první zaznamenanou změnou');
  }

  function handleShowOlder() {
    setLimit(limit + 50);
  }

  return {
    visibleEntries,
    latestEntryId: history.at(-1)?.id,
    hasOlder: history.length > limit,
    empty: !history.length,
    invoiceNames,
    loading,
    busy,
    error,
    message,
    handleReload,
    handleRestoreEntry,
    handleRestoreInitial,
    handleShowOlder,
  };
}
