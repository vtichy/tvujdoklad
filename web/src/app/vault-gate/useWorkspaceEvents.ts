import { useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { setAccountAccess } from '../../shared/account/context';
import { isLoggedOutSession, revokeLoggedOutSession } from '../../shared/account/session';
import { localMessage } from '../../shared/api/messages';
import {
  closeBrowserWorkspace,
  workspaceTransitionMessage,
} from '../../shared/vault/browser-workflow';
import { deviceEvidenceState } from '../../shared/vault/device-evidence';
import { disposeObjectUrls } from '../../shared/vault/downloads';
import {
  discardClosedEditor,
  hasPendingEditor,
  preserveEditorBeforeLock,
  setEditorPending,
  type EditorState,
} from '../../shared/vault/editor-recovery';
import {
  activeStorage,
  getSaveState,
  getSessionLifecycle,
  vaultSession,
} from '../../shared/vault/session';
import type { AccessMode } from './AccessForm';
import { initializeWorkspace } from './workspaceStartup';

type Setter<T> = Dispatch<SetStateAction<T>>;

export interface WorkspaceEventsTarget {
  cloudIntent: boolean;
  startupEpoch: RefObject<number>;
  cancelPendingDecision: () => void;
  setDeviceLocal: Setter<boolean>;
  setExists: Setter<boolean | null>;
  setRecoveredEditor: Setter<EditorState | null>;
  setUnlocked: Setter<boolean>;
  setMode: Setter<AccessMode>;
  setError: Setter<string>;
  setClosing: Setter<boolean>;
  setPassword: Setter<string>;
  setCloudOpen: Setter<boolean>;
  setDiscardLogout: Setter<((discard: boolean) => void) | null>;
}

/** Starts the workspace once and follows lock, sign-out, cloud and page lifecycle events. */
export function useWorkspaceEvents(target: WorkspaceEventsTarget) {
  const {
    cloudIntent,
    startupEpoch,
    cancelPendingDecision,
    setDeviceLocal,
    setExists,
    setRecoveredEditor,
    setUnlocked,
    setMode,
    setError,
    setClosing,
    setPassword,
    setCloudOpen,
    setDiscardLogout,
  } = target;
  // Startup intent is consumed once; cloud navigation never reinitializes the workspace.
  const startupIntent = useRef(cloudIntent);
  useEffect(() => {
    let disposed = false;
    const expectedStartup = startupEpoch.current;
    void initializeWorkspace(startupIntent.current)
      .then((state) => {
        if (disposed || expectedStartup !== startupEpoch.current) return;
        setDeviceLocal(state.device);
        setExists(state.exists);
        setRecoveredEditor(state.editor);
        setUnlocked(state.unlocked);
        setMode('unlock');
      })
      .catch((cause) => {
        if (!disposed && expectedStartup === startupEpoch.current) setError(localMessage(cause));
      });
    const close = (
      intent: 'lock' | 'signout' | 'open-archive',
      accountId?: string,
      revoke = true,
    ) => {
      setClosing(true);
      if (intent === 'signout') startupEpoch.current++;
      void closeBrowserWorkspace(
        intent,
        accountId,
        revoke,
        () =>
          new Promise<boolean>((resolve) => {
            setDiscardLogout(() => resolve);
          }),
      )
        .then((next) => {
          if (!next) return;
          setExists((value) => value ?? false);
          setError('');
          setUnlocked(false);
          setRecoveredEditor(null);
          setPassword('');
          setCloudOpen(next === 'account');
          setMode(next === 'restore' ? 'restore' : 'unlock');
        })
        .catch((cause) => {
          setError(workspaceTransitionMessage(cause));
          setUnlocked(vaultSession.unlocked);
          if (!vaultSession.unlocked) setCloudOpen(true);
        })
        .finally(() => setClosing(false));
    };
    const lock = () => close('lock');
    const signout = (event: Event) => close('signout', (event as CustomEvent<string>).detail);
    const restore = () => close('open-archive');
    const expired = () => close('signout', undefined, false);
    const logoutChanged = (event: StorageEvent) => {
      if (event.key === 'tvujdoklad.account-logout' && event.newValue && isLoggedOutSession()) {
        close('signout', undefined, false);
      }
    };
    const reconnect = () => {
      void revokeLoggedOutSession();
    };
    reconnect();
    window.addEventListener('storage', logoutChanged);
    window.addEventListener('online', reconnect);
    window.addEventListener('focus', reconnect);
    const signedout = () => {
      setClosing(false);
      setUnlocked(false);
      setRecoveredEditor(null);
      setPassword('');
      setCloudOpen(true);
    };
    const cloud = () => {
      const url = new URL(location.href);
      url.searchParams.delete('local');
      url.searchParams.set('cloud', '');
      history.replaceState(null, '', url);
      const lifecycle = getSessionLifecycle();
      void preserveEditorBeforeLock()
        .then(() => {
          if (lifecycle !== getSessionLifecycle()) throw new Error('ACCOUNT_CHANGED');
          setCloudOpen(true);
        })
        .catch((cause) => setError(workspaceTransitionMessage(cause)));
    };
    window.addEventListener('dock:cloud', cloud);
    window.addEventListener('dock:lock', lock);
    window.addEventListener('dock:signout', signout);
    window.addEventListener('dock:signedout', signedout);
    window.addEventListener('dock:account-expired', expired);
    window.addEventListener('dock:open-archive', restore);
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (
        activeStorage.accountId &&
        (hasPendingEditor() || vaultSession.saving || getSaveState().phase === 'saving')
      ) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    let accountClosed = false;
    const pagehide = () => {
      if (!activeStorage.accountId) return;
      accountClosed = true;
      discardClosedEditor();
      vaultSession.lock();
      activeStorage.disposeCloud();
      setAccountAccess(null, null);
      setEditorPending(false);
      disposeObjectUrls();
      setUnlocked(false);
      setRecoveredEditor(null);
      setCloudOpen(true);
      window.dispatchEvent(new Event('dock:account-closing'));
    };
    const pageshow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      pagehide();
      // The account starts again as after opening the application, with or without a kept key.
      if (accountClosed) location.reload();
    };
    let hiddenAt = 0;
    const visibility = () => {
      if (activeStorage.accountId) return;
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 5 * 60_000) {
        const lifecycle = getSessionLifecycle();
        void deviceEvidenceState().then((device) => {
          if (!device && !activeStorage.accountId && lifecycle === getSessionLifecycle()) lock();
        });
      }
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('pagehide', pagehide);
    window.addEventListener('pageshow', pageshow);
    return () => {
      disposed = true;
      cancelPendingDecision();
      window.removeEventListener('storage', logoutChanged);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('focus', reconnect);
      window.removeEventListener('dock:cloud', cloud);
      window.removeEventListener('dock:lock', lock);
      window.removeEventListener('dock:signout', signout);
      window.removeEventListener('dock:signedout', signedout);
      window.removeEventListener('dock:account-expired', expired);
      window.removeEventListener('dock:open-archive', restore);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', pagehide);
      window.removeEventListener('pageshow', pageshow);
    };
    // Only refs, state setters and a stable callback: the listeners are installed once per mount.
  }, [
    startupEpoch,
    cancelPendingDecision,
    setDeviceLocal,
    setExists,
    setRecoveredEditor,
    setUnlocked,
    setMode,
    setError,
    setClosing,
    setPassword,
    setCloudOpen,
    setDiscardLogout,
  ]);
}
