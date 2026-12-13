import { useEffect, useState } from 'react';
import type { AppProfile, LedgerData } from '@tvujdoklad/core/types';
import { apiGetLedger, apiGetSnapshot } from './store';

const emptyLedger: LedgerData = { contacts: [], invoices: [], payments: [] };

/** The callbacks must keep their identity; a new `onProfileLoaded` would read the vault again. */
interface LedgerSnapshotOptions {
  /** Receives the profile read together with the ledger when the workspace opens. */
  onProfileLoaded: (profile: AppProfile) => void;
  /** Receives the profile after a `dock:refresh`, for example after a restore. */
  onProfileRefreshed: (profile: AppProfile) => void;
  onError: (message: string) => void;
}

/** The ledger view of the open evidence, re-read whenever the vault reports a change. */
export function useLedgerSnapshot({
  onProfileLoaded,
  onProfileRefreshed,
  onError,
}: LedgerSnapshotOptions) {
  const [data, setData] = useState<LedgerData>(emptyLedger);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let disposed = false;
    apiGetSnapshot()
      .then(({ ledger, profile }) => {
        if (disposed) return;
        setData(ledger);
        onProfileLoaded(profile);
      })
      .catch((error) => {
        if (!disposed) onError(error.message);
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, [onProfileLoaded, onError]);

  useEffect(() => {
    const refresh = () => {
      apiGetSnapshot()
        .then(({ ledger, profile }) => {
          setData(ledger);
          onProfileRefreshed(profile);
        })
        .catch((cause) => onError(cause.message));
    };
    const ledgerChanged = () => {
      void apiGetLedger()
        .then(setData)
        .catch((cause) => onError(cause.message));
    };
    window.addEventListener('dock:refresh', refresh);
    window.addEventListener('dock:changed', ledgerChanged);
    return () => {
      window.removeEventListener('dock:refresh', refresh);
      window.removeEventListener('dock:changed', ledgerChanged);
    };
  }, [onProfileRefreshed, onError]);

  const refreshLedger = async () => {
    setData(await apiGetLedger());
  };

  return { data, loading, refreshLedger };
}
