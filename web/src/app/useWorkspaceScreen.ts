import { useCallback, useEffect, useRef, useState } from 'react';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import type { EditorController } from '../shared/editor/useEditorController';
import { rememberCloudReturn, rememberedScreen, rememberScreen } from './rememberedScreen';
import { initialScreen, isDocumentScreen, leaveWarning, type Screen } from './workspaceScreens';

interface WorkspaceScreenOptions {
  editors: EditorController;
  /** Runs when the user leaves an invoice list, before the next screen renders. */
  onLeaveDocuments: () => void;
}

/** The workspace shell: current screen, issuer editing, quick navigation, menu and help. */
export function useWorkspaceScreen({ editors, onLeaveDocuments }: WorkspaceScreenOptions) {
  const [screen, setScreen] = useState<Screen>(() =>
    initialScreen(location.search, rememberedScreen()),
  );
  useEffect(() => {
    rememberScreen(screen);
  }, [screen]);

  const [issuerEdit, setIssuerEdit] = useState<LedgerInvoice | null>(null);
  const wasEditingIssuer = useRef(false);
  useEffect(() => {
    if (wasEditingIssuer.current && !issuerEdit) {
      window.scrollTo({ top: 0 });
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Stáhnout PDF"]')
        ?.focus({ preventScroll: true });
    }
    wasEditingIssuer.current = Boolean(issuerEdit);
  }, [issuerEdit]);

  const [commandOpen, setCommandOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen]);
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((value) => !value);
      }
      if (event.key === 'Escape') setCommandOpen(false);
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);

  // The state only re-renders the shell; leaving reads the ref so the answer is never stale.
  const [, setIncomeTaxDirty] = useState(false);
  const incomeTaxDirty = useRef(false);
  const handleIncomeTaxDirtyChange = useCallback((dirty: boolean) => {
    incomeTaxDirty.current = dirty;
    setIncomeTaxDirty(dirty);
  }, []);

  /** Changes the screen unless the owner keeps unsaved work; tells whether `next` is now shown. */
  const trySetScreen = (next: Screen): boolean => {
    if (issuerEdit) {
      setIssuerEdit(null);
      setScreen(next);
      return true;
    }
    if (next === screen) return true;
    const warning = leaveWarning(screen, {
      incomeTax: incomeTaxDirty.current,
      invoice: editors.current.invoice.dirty,
      contact: editors.current.contact.dirty,
      payment: editors.current.payment.dirty,
    });
    if (warning && !window.confirm(warning)) return false;
    editors.leave(screen, next);
    if (isDocumentScreen(screen)) {
      onLeaveDocuments();
      window.scrollTo({ top: 0 });
    }
    setScreen(next);
    return true;
  };

  const openCloud = () => {
    rememberCloudReturn(screen);
    window.dispatchEvent(new Event('dock:cloud'));
  };

  return {
    screen,
    setScreen,
    trySetScreen,
    issuerEdit,
    setIssuerEdit,
    commandOpen,
    setCommandOpen,
    menuOpen,
    setMenuOpen,
    helpOpen,
    setHelpOpen,
    openCloud,
    handleIncomeTaxDirtyChange,
  };
}
