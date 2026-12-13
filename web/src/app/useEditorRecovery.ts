import { useContext, useEffect, useMemo, useRef } from 'react';
import type { AppProfile } from '@tvujdoklad/core/types';
import type { useEditorController } from '../shared/editor/useEditorController';
import {
  EditorContext,
  registerEditorCapture,
  registerEditorSave,
  setEditorPending,
} from '../shared/vault/editor-recovery';
import { vaultSession } from '../shared/vault/session';
import { recoveredScreen, type Screen } from './workspaceScreens';

const AUTOSAVE_DELAY_MS = 800;

interface EditorRecoveryOptions {
  controller: ReturnType<typeof useEditorController>;
  /** Recovery waits for the first ledger read, so the recovered forms replace loaded records. */
  loading: boolean;
  screen: Screen;
  onScreen: (screen: Screen) => void;
  profile: AppProfile;
  profileUnsaved: boolean;
  onProfile: (profile: AppProfile) => void;
  onMessage: (message: string) => void;
}

/**
 * Restores unsaved forms offered by the vault gate once, then keeps an encrypted recovery copy
 * of the current forms and unsaved profile in the vault session.
 */
export function useEditorRecovery({
  controller: { editors, state: editorWorkspace },
  loading,
  screen,
  onScreen,
  profile,
  profileUnsaved,
  onProfile,
  onMessage,
}: EditorRecoveryOptions) {
  const recoveredEditor = useContext(EditorContext);
  const recoveryApplied = useRef(false);
  const workingState = useMemo(
    () => editors.recovery(screen, profileUnsaved ? profile : null, editorWorkspace),
    [editors, editorWorkspace, screen, profileUnsaved, profile],
  );

  useEffect(() => {
    if (loading || recoveryApplied.current) return;
    recoveryApplied.current = true;
    if (!recoveredEditor) return;
    const value = recoveredEditor;
    editors.recover(value);
    // A draft based on an older saved profile could never be saved; the saved profile wins.
    const profileDraft =
      value.profile && value.profile.localRevision === profile.localRevision ? value.profile : null;
    if (profileDraft) onProfile(profileDraft);
    const returnScreen = recoveredScreen(location.search, value.screen);
    if (returnScreen) onScreen(returnScreen);
    if (
      value.invoiceDirty ||
      value.contactDirty ||
      value.paymentDirty ||
      (profileDraft && JSON.stringify(profileDraft) !== JSON.stringify(profile))
    )
      onMessage('Obnoveny rozepsané změny. Nejprve je zkontrolujte a uložte.');
  }, [loading, recoveredEditor, profile, editors, onProfile, onScreen, onMessage]);

  useEffect(() => {
    if (loading) return;
    const capture = () => editors.recovery(screen, profileUnsaved ? profile : null);
    const unregisterCapture = registerEditorCapture(capture);
    let active = true;
    const save = async () => {
      const value = capture();
      await vaultSession.saveEditor(value);
      if (active) setEditorPending(false);
    };
    setEditorPending(Boolean(capture()));
    const unregister = registerEditorSave(save);
    const timer = setTimeout(() => {
      void save().catch(() =>
        onMessage(
          'Rozepsané změny se nepodařilo průběžně uložit. Než aplikaci zavřete, uložte formulář.',
        ),
      );
    }, AUTOSAVE_DELAY_MS);
    return () => {
      active = false;
      unregister();
      unregisterCapture();
      clearTimeout(timer);
    };
  }, [workingState, loading, editors, screen, profileUnsaved, profile, onMessage]);

  useEffect(() => {
    const restored = () => editors.reset();
    window.addEventListener('dock:restored', restored);
    return () => window.removeEventListener('dock:restored', restored);
  }, [editors]);
}
