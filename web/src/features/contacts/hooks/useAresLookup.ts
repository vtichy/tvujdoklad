import { useEffect, useRef, useState } from 'react';
import type { Contact } from '@tvujdoklad/core/types';
import type { EditorController } from '../../../shared/editor/useEditorController';
import { apiLookupAresByIco, normalizeIco } from '../../../shared/api/ares';
import { aresContactPatch } from '../../../shared/ledger/drafts';

export interface AresStatus {
  text: string;
  succeeded: boolean;
}

/** Fills the edited contact from ARES; a response for another contact or IČO is dropped. */
export function useAresLookup(editors: EditorController, draft: Contact | null) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<AresStatus | null>(null);
  const lookupSeq = useRef(0);

  useEffect(() => {
    ++lookupSeq.current;
    setLoading(false);
    setStatus(null);
  }, [draft?.id, draft?.ico]);

  const lookup = (icoValue?: string) => {
    const draftSnapshot = editors.current.contact.value;
    if (!draftSnapshot) return;

    const ico = normalizeIco(icoValue ?? draftSnapshot.ico);
    if (!ico) {
      setStatus(null);
      return;
    }
    if (ico.length !== 8) {
      setStatus({ text: 'IČO musí mít 8 číslic.', succeeded: false });
      return;
    }

    const lookupId = ++lookupSeq.current;
    const isCurrent = () =>
      lookupId === lookupSeq.current &&
      editors.current.contact.value?.id === draftSnapshot.id &&
      normalizeIco(editors.current.contact.value.ico) === ico;
    setLoading(true);
    setStatus(null);

    void apiLookupAresByIco(ico)
      .then((company) => {
        if (!isCurrent()) return;
        editors.edit('contact', aresContactPatch(editors.current.contact.value!, company));
        setStatus({ text: 'Údaje doplněny z ARES.', succeeded: true });
      })
      .catch((error: unknown) => {
        if (!isCurrent()) return;
        setStatus({
          text: error instanceof Error ? error.message : 'Načtení firmy z ARES selhalo.',
          succeeded: false,
        });
      })
      .finally(() => {
        if (!isCurrent()) return;
        setLoading(false);
      });
  };

  const clearStatus = () => setStatus(null);

  return { loading, status, lookup, clearStatus };
}
