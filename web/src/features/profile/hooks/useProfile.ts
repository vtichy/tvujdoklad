import { useCallback, useState } from 'react';
import { defaultAppProfile, type AppProfile } from '@tvujdoklad/core/types';
import { formatCzechZip } from '../../../shared/lib/address';
import { apiPutProfile } from '../../../shared/ledger/store';

/** The business profile being edited and whether it differs from the saved one. */
export function useProfile(onMessage: (message: string) => void) {
  const [profile, setProfile] = useState<AppProfile>(() => defaultAppProfile());
  const [savedJson, setSavedJson] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const unsaved = savedJson !== JSON.stringify(profile);

  const loaded = useCallback((saved: AppProfile) => {
    setProfile(saved);
    setSavedJson(JSON.stringify(saved));
  }, []);

  // An external refresh must not overwrite edits the user has not saved yet.
  const refreshed = useCallback(
    (saved: AppProfile) => {
      setProfile((current) => (unsaved ? current : saved));
      setSavedJson(JSON.stringify(saved));
    },
    [unsaved],
  );

  /** Saves the edited profile, or `next` when a caller prepared the whole profile itself. */
  const save = async (next: AppProfile = profile) => {
    setSaving(true);
    try {
      const normalized = {
        ...next,
        issuer: { ...next.issuer, zip: formatCzechZip(next.issuer.zip) },
      };
      const saved = await apiPutProfile(normalized);
      setProfile(saved);
      setSavedJson(JSON.stringify(saved));
      onMessage('Profil byl uložen.');
      return true;
    } catch (e) {
      onMessage(e instanceof Error ? e.message : 'Uložení profilu selhalo.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { profile, setProfile, unsaved, saving, loaded, refreshed, save };
}
