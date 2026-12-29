import { hasOwnBrowserData } from './device-evidence';
import { type Sealed, type VaultEnvelope } from '@tvujdoklad/core/crypto';
import type { VaultOpeningOptions } from '@tvujdoklad/core/vault';
import type { LocalLedger } from '@tvujdoklad/core/model';
import { beginAccountLogout, revokeLoggedOutSession } from '../account/session';
import { preserveEditorBeforeLock } from './editor-recovery';
import { localMessage } from '../api/messages';
import {
  activeStorage,
  forgetAccountCredential,
  getSessionLifecycle,
  vaultSession,
} from './session';
import { setAccountAccess } from '../account/context';
import { clearAccessDraft } from '../account/access-draft';
import { captureClosedEditor, discardClosedEditor } from './editor-recovery';
import { disposeObjectUrls } from './downloads';

class EditPreservationError extends Error {}
export function workspaceTransitionMessage(cause: unknown) {
  return cause instanceof EditPreservationError
    ? 'Rozepsané změny se nepodařilo uložit, formulář proto zůstal otevřený. Uložte ho a akci zopakujte.'
    : localMessage(cause);
}

let closing = false;
export async function closeBrowserWorkspace(
  intent: 'lock' | 'signout' | 'open-archive',
  expectedAccountId?: string,
  revoke = true,
  approveDiscard: () => Promise<boolean> = async () =>
    confirm('Rozepsané změny se nepodařilo uložit. Když se teď odhlásíte, ztratíte je.'),
): Promise<'unlock' | 'account' | 'restore' | null> {
  if ((closing && revoke) || (!vaultSession.unlocked && intent !== 'signout')) return null;
  closing = true;
  const lifecycle = getSessionLifecycle();
  const accountId = activeStorage.accountId;
  try {
    if (intent === 'signout' && !revoke) {
      if (accountId) captureClosedEditor(accountId);
    } else if (vaultSession.unlocked) {
      try {
        await preserveEditorBeforeLock();
      } catch (cause) {
        if (intent !== 'signout')
          throw new EditPreservationError('EDITOR_PRESERVATION_FAILED', { cause });
        if (!(await approveDiscard())) return null;
      }
    }
    if (lifecycle !== getSessionLifecycle()) throw new Error('ACCOUNT_CHANGED');
    if (intent === 'signout') {
      if (revoke) discardClosedEditor();
      const url = new URL(location.href);
      url.searchParams.set('cloud', '');
      url.searchParams.delete('signup');
      url.searchParams.delete('local');
      history.replaceState(null, '', url);
      if (revoke) beginAccountLogout(expectedAccountId ?? accountId ?? undefined);
      window.dispatchEvent(new Event('dock:account-closing'));
      vaultSession.lock();
      activeStorage.disposeCloud();
      setAccountAccess(null, null);
      disposeObjectUrls();
      if (revoke) void revokeLoggedOutSession();
      clearAccessDraft();
      window.dispatchEvent(new Event('dock:signedout'));
      await forgetAccountCredential();
      return 'account';
    }
    if (intent !== 'open-archive') vaultSession.lock();
    return intent === 'open-archive' ? 'restore' : accountId ? 'account' : 'unlock';
  } finally {
    closing = false;
  }
}

export async function openBrowserEvidence(
  archive: Uint8Array | VaultEnvelope,
  secret: string,
  recovery = false,
  load?: (id: string) => Promise<Sealed | null>,
  beforeWrite?: (data: LocalLedger) => Promise<unknown>,
  approveReplacement: () => boolean | Promise<boolean> = () =>
    confirm(
      'Záloha nahradí evidenci, kterou teď máte v prohlížeči. Co v záloze není, ztratíte. Chcete evidenci nahradit?',
    ),
  options: VaultOpeningOptions = {},
) {
  options.assertCurrent?.();
  activeStorage.useBrowser();
  return vaultSession.restore(archive, secret, recovery, load, true, {
    ...options,
    approveReplacement: async () => !(await hasOwnBrowserData()) || (await approveReplacement()),
    beforeWrite,
  });
}
