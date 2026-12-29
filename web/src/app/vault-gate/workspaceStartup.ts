import { accountLogout, accountSessionReference } from '../../shared/account/session';
import {
  createDeviceEvidence,
  deviceEvidenceState,
  resumeDeviceEvidence,
} from '../../shared/vault/device-evidence';
import { editorState, type EditorState } from '../../shared/vault/editor-recovery';
import {
  activeStorage,
  forgetAccountCredential,
  getSessionLifecycle,
  vaultSession,
} from '../../shared/vault/session';

interface WorkspaceStartup {
  exists: boolean;
  device: boolean;
  editor: EditorState | null;
  unlocked: boolean;
}

let startup: Promise<WorkspaceStartup> | null = null;

/** Opens browser evidence once per page; concurrent callers share the running startup. */
export function initializeWorkspace(cloudIntent: boolean) {
  if (!startup)
    startup = (async () => {
      const lifecycle = getSessionLifecycle();
      const assertCurrent = () => {
        if (lifecycle !== getSessionLifecycle())
          throw new DOMException('Workspace closed', 'AbortError');
      };
      if (!vaultSession.unlocked) activeStorage.useBrowser();
      if (!accountSessionReference() || accountLogout()) await forgetAccountCredential();
      let value = await vaultSession.storage.read();
      assertCurrent();
      if (!value && vaultSession.unlocked) vaultSession.lock();
      if (!vaultSession.unlocked) {
        if (!value && !cloudIntent) {
          await createDeviceEvidence();
          value = await vaultSession.storage.read();
        } else if (value && !cloudIntent) await resumeDeviceEvidence(assertCurrent);
      }
      const device = Boolean(await deviceEvidenceState());
      const editor = vaultSession.unlocked ? editorState(await vaultSession.loadEditor()) : null;
      return { exists: Boolean(value), device, editor, unlocked: vaultSession.unlocked };
    })().finally(() => {
      startup = null;
    });
  return startup;
}
