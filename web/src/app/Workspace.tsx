import { useEffect, useSyncExternalStore } from 'react';
import { LocalStatus } from '../features/backup';
import { useContactEditor } from '../features/contacts';
import { HelpPanel } from '../features/help';
import {
  listDocumentKind,
  TestInvoiceDecision,
  useInvoiceAttachments,
  useInvoiceEditor,
  useInvoiceList,
  useInvoicePdf,
} from '../features/invoices';
import { usePaymentEditor } from '../features/payments';
import { swiftForBankCode, useProfile } from '../features/profile';
import { ContactsPage } from '../pages/ContactsPage';
import { DataPage } from '../pages/DataPage';
import { HistoryPage } from '../pages/HistoryPage';
import { IncomeTaxPage } from '../pages/IncomeTaxPage';
import { InvoicesPage } from '../pages/InvoicesPage';
import { OverviewPage } from '../pages/OverviewPage';
import { PaymentsPage } from '../pages/PaymentsPage';
import { ProfilePage } from '../pages/ProfilePage';
import { VatPage } from '../pages/VatPage';
import { getAccountContext, subscribeAccount } from '../shared/account/context';
import { invoiceScreen, useEditorController } from '../shared/editor/useEditorController';
import { useLedgerSnapshot } from '../shared/ledger/useLedgerSnapshot';
import { useDetailFirstLayout } from '../shared/lib/useDetailFirstLayout';
import { useFlashMessage } from '../shared/lib/useFlashMessage';
import { Toast } from '../shared/ui/Toast';
import { BackupEditorContext } from '../shared/vault/editor-recovery';
import type { Command } from './commands';
import { QuickNavigation } from './QuickNavigation';
import { Sidebar } from './Sidebar';
import { useEditorRecovery } from './useEditorRecovery';
import { useWorkspaceScreen } from './useWorkspaceScreen';
import { isDocumentScreen, visibleNavigation } from './workspaceScreens';

/** The unlocked evidence: navigation, the current screen and the editors behind it. */
export function Workspace() {
  const cloudAccess = useSyncExternalStore(subscribeAccount, getAccountContext);
  // The server decides the entitlement: a paid account, or any account of an own installation.
  const canImport = cloudAccess.aiAvailable;
  const editorController = useEditorController();
  const { editors, state: editorWorkspace } = editorController;
  const shell = useWorkspaceScreen({
    editors,
    // Called from a navigation event, after the invoice list below exists.
    onLeaveDocuments: () => invoiceList.expandList(),
  });
  const { screen, setScreen, trySetScreen, issuerEdit, setIssuerEdit } = shell;
  const [message, setMessage] = useFlashMessage();
  const {
    profile,
    setProfile,
    unsaved: profileUnsaved,
    saving: profileSaving,
    loaded: profileLoaded,
    refreshed: profileRefreshed,
    save: saveProfile,
  } = useProfile(setMessage);
  const { data, loading, refreshLedger } = useLedgerSnapshot({
    onProfileLoaded: profileLoaded,
    onProfileRefreshed: profileRefreshed,
    onError: setMessage,
  });
  // Recovery runs after the first read and before the editors are reconciled with it below.
  useEditorRecovery({
    controller: editorController,
    loading,
    screen,
    onScreen: setScreen,
    profile,
    profileUnsaved,
    onProfile: setProfile,
    onMessage: setMessage,
  });
  const vatPayer = profile.vatPeriod !== null;
  const navigation = visibleNavigation(vatPayer);
  const detailFirst = useDetailFirstLayout();

  const invoiceList = useInvoiceList({
    editors,
    record: editorWorkspace.invoice,
    data,
    list: isDocumentScreen(screen) ? screen : null,
    detailFirst,
  });
  const contacts = useContactEditor({
    editors,
    record: editorWorkspace.contact,
    data,
    defaults: profile.defaults,
    detailFirst,
    refreshLedger,
    onMessage: setMessage,
  });
  const payments = usePaymentEditor({
    editors,
    record: editorWorkspace.payment,
    savingPaymentId: editorWorkspace.savingPaymentId,
    data,
    detailFirst,
    refreshLedger,
    onMessage: setMessage,
  });
  const invoiceEditor = useInvoiceEditor({
    editors,
    record: editorWorkspace.invoice,
    data,
    profile,
    vatPayer,
    resolvedId: invoiceList.resolvedId,
    select: invoiceList.select,
    createContact: contacts.createPlaceholder,
    onScreen: setScreen,
    refreshLedger,
    onMessage: setMessage,
  });
  const attachments = useInvoiceAttachments({ editors, refreshLedger, onMessage: setMessage });
  const pdf = useInvoicePdf({ data, profile, onMessage: setMessage });

  useEffect(() => {
    editors.reconcile(data, {
      invoice: invoiceList.resolvedId,
      contact: contacts.resolvedId,
      payment: editorWorkspace.payment.selectedId,
    });
  }, [
    editors,
    data,
    invoiceList.resolvedId,
    contacts.resolvedId,
    editorWorkspace.payment.selectedId,
    editorWorkspace.invoice.localDrafts,
    editorWorkspace.contact.localDrafts,
    editorWorkspace.payment.localDrafts,
  ]);

  // A mobile detail replaces a long list; always enter it at the beginning.
  useEffect(() => {
    if (detailFirst) window.scrollTo({ top: 0 });
  }, [
    detailFirst,
    editorWorkspace.invoice.selectedId,
    editorWorkspace.contact.selectedId,
    editorWorkspace.payment.selectedId,
  ]);

  const handleOpenInvoice = (invoiceId: string) => {
    const invoice = data.invoices.find((item) => item.id === invoiceId);
    if (!invoice) return;
    trySetScreen(invoiceScreen(invoice));
    editors.select('invoice', invoice.id, invoice);
  };

  const handleSaveIssuer = async () => {
    if (await saveProfile()) {
      setIssuerEdit(null);
      setMessage('Údaje byly uloženy. Nyní můžete stáhnout fakturu.');
    }
  };

  const saveAllChanges = async () => {
    if (editors.current.invoice.dirty) await invoiceEditor.save();
    if (editors.current.contact.dirty) await contacts.save();
    if (editors.current.payment.dirty) await payments.save();
    const profileSaved = !profileUnsaved || (await saveProfile());
    return (
      profileSaved &&
      !editors.current.invoice.dirty &&
      !editors.current.contact.dirty &&
      !editors.current.payment.dirty
    );
  };

  const handleCreateInvoice = () => {
    if (!trySetScreen('issued')) return;
    const { kind, documentType } = listDocumentKind('issued');
    void invoiceEditor.create(kind, documentType);
  };

  const closeCommandThen = (action: () => void) => () => {
    shell.setCommandOpen(false);
    action();
  };
  const commands: Command[] = [
    ...navigation.map(([value, label]) => ({
      id: value,
      label,
      group: null,
      run: closeCommandThen(() => void trySetScreen(value)),
    })),
    {
      id: 'create-invoice',
      label: 'Nová faktura',
      group: 'Akce',
      run: closeCommandThen(handleCreateInvoice),
    },
    {
      id: 'backup',
      label: 'Zálohovat',
      group: 'Akce',
      run: closeCommandThen(() => window.dispatchEvent(new Event('dock:backup'))),
    },
    {
      id: 'help',
      label: 'Nápověda',
      group: 'Akce',
      run: closeCommandThen(() => shell.setHelpOpen(true)),
    },
  ];

  const workspaceScreen = navigation.some(([key]) => key === screen) ? screen : 'overview';
  const activeScreen = issuerEdit ? 'issuer' : workspaceScreen;
  const hasUnsavedChanges =
    invoiceEditor.dirty || contacts.dirty || payments.dirty || profileUnsaved;
  const testIdentityRequest = pdf.testIdentityRequest;

  return (
    <BackupEditorContext.Provider
      value={{ hasChanges: hasUnsavedChanges, saveChanges: saveAllChanges }}
    >
      <div className="app">
        <a className="skip-link" href="#workspace-content">
          Přejít k obsahu
        </a>
        <Sidebar
          navigation={navigation}
          workspaceScreen={workspaceScreen}
          activeScreen={activeScreen}
          menuOpen={shell.menuOpen}
          onMenuOpenChange={shell.setMenuOpen}
          onNavigate={(next) => void trySetScreen(next)}
          onCreateInvoice={handleCreateInvoice}
          onOpenCommand={() => shell.setCommandOpen(true)}
          onOpenHelp={() => shell.setHelpOpen(true)}
          onAccount={shell.openCloud}
        />

        <main className="main" id="workspace-content" tabIndex={-1}>
          <LocalStatus hasDraft={hasUnsavedChanges} onAccount={shell.openCloud} />

          {testIdentityRequest && (
            <TestInvoiceDecision
              onProfile={() => {
                setIssuerEdit(testIdentityRequest);
                pdf.dismissTestIdentityRequest();
                window.scrollTo({ top: 0 });
              }}
              onContinue={() => {
                pdf.dismissTestIdentityRequest();
                pdf.download(testIdentityRequest);
              }}
              onClose={pdf.dismissTestIdentityRequest}
            />
          )}
          {activeScreen === 'activity' && <HistoryPage />}
          {activeScreen === 'data' && <DataPage />}
          {shell.commandOpen && (
            <QuickNavigation commands={commands} onClose={() => shell.setCommandOpen(false)} />
          )}
          {shell.helpOpen && (
            <HelpPanel screen={activeScreen} onClose={() => shell.setHelpOpen(false)} />
          )}
          {loading && (
            <section className="card">
              <div className="msg">Načítám evidenci…</div>
            </section>
          )}

          {!loading && activeScreen === 'overview' && (
            <OverviewPage
              data={data}
              profile={profile}
              vatPayer={vatPayer}
              profileSaving={profileSaving}
              swiftForBankCode={swiftForBankCode}
              onSaveProfile={saveProfile}
              onCreateInvoice={handleCreateInvoice}
            />
          )}
          {!loading && activeScreen === 'payments' && (
            <PaymentsPage payments={payments} vatPayer={vatPayer} detailFirst={detailFirst} />
          )}
          {!loading && isDocumentScreen(activeScreen) && (
            <InvoicesPage
              list={activeScreen}
              invoices={invoiceList}
              editor={invoiceEditor}
              attachments={attachments}
              pdf={pdf}
              data={data}
              defaults={profile.defaults}
              vatPayer={vatPayer}
              detailFirst={detailFirst}
              canImport={canImport}
              onOpenImportAccess={() =>
                cloudAccess.accountId ? shell.openCloud() : void trySetScreen('data')
              }
            />
          )}
          {!loading && activeScreen === 'contacts' && (
            <ContactsPage contacts={contacts} vatPayer={vatPayer} detailFirst={detailFirst} />
          )}

          {issuerEdit && (
            <ProfilePage
              profile={profile}
              onChange={setProfile}
              saving={profileSaving}
              unsaved={profileUnsaved}
              onCancel={() => setIssuerEdit(null)}
              onSave={() => void handleSaveIssuer()}
            />
          )}
          {!loading && activeScreen === 'profile' && (
            <ProfilePage
              profile={profile}
              onChange={setProfile}
              saving={profileSaving}
              unsaved={profileUnsaved}
              onSave={() => void saveProfile()}
            />
          )}

          {!loading && activeScreen === 'incomeTax' && (
            <IncomeTaxPage onDirtyChange={shell.handleIncomeTaxDirtyChange} />
          )}
          {!loading && activeScreen === 'vat' && (
            <VatPage
              data={data}
              profile={profile}
              profileUnsaved={profileUnsaved}
              profileSaving={profileSaving}
              refreshLedger={refreshLedger}
              onOpenProfile={() => void trySetScreen('profile')}
              onMessage={setMessage}
              onOpenInvoice={handleOpenInvoice}
            />
          )}
        </main>

        <Toast message={message} onDismiss={() => setMessage('')} />
      </div>
    </BackupEditorContext.Provider>
  );
}
