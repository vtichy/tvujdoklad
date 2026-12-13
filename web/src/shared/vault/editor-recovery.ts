import type { IncomeTaxDraft } from '@tvujdoklad/core/income-tax';
import { createContext } from 'react';
import type { AppProfile, Contact, LedgerInvoice, LedgerPayment } from '@tvujdoklad/core/types';
export interface EditorState {
  version: 1;
  incomeTax?: IncomeTaxDraft;
  screen: string;
  invoice: LedgerInvoice | null;
  contact: Contact | null;
  payment: LedgerPayment | null;
  profile: AppProfile | null;
  invoices: LedgerInvoice[];
  contacts: Contact[];
  payments: LedgerPayment[];
  selectedInvoiceId: string;
  selectedContactId: string;
  selectedPaymentId: string;
  invoiceDirty: boolean;
  contactDirty: boolean;
  paymentDirty: boolean;
}
export const EditorContext = createContext<EditorState | null>(null);
// Participants preserve pending edits before any workspace transition. This may save an
// encrypted UI recovery draft or commit a domain draft. Rejection must stop the transition.
const editorSaves = new Set<() => Promise<void>>();
export function registerEditorSave(save: () => Promise<void>) {
  editorSaves.add(save);
  return () => {
    editorSaves.delete(save);
  };
}
export async function preserveEditorBeforeLock() {
  for (const save of editorSaves) await save();
}
export function editorState(value: unknown): EditorState | null {
  if (value === null) return null;
  const state = value as EditorState;
  if (
    !state ||
    state.version !== 1 ||
    typeof state.screen !== 'string' ||
    !Array.isArray(state.invoices) ||
    !Array.isArray(state.contacts) ||
    !Array.isArray(state.payments)
  )
    throw new Error('EDITOR_RECOVERY_UNSUPPORTED');
  return state;
}

export const BackupEditorContext = createContext({
  hasChanges: false,
  saveChanges: async (): Promise<boolean> => true,
});

// One inaccessible form snapshot may outlive forced authentication expiry in this document.
// It contains no key and is offered only after explicit access to the same account.
let closedEditor: { accountId: string; value: EditorState } | null = null;
let captureEditor: (() => EditorState | null) | null = null;
let captureTax: (() => IncomeTaxDraft | null) | null = null;
export function registerTaxCapture(capture: () => IncomeTaxDraft | null) {
  captureTax = capture;
  return () => {
    if (captureTax === capture) captureTax = null;
  };
}
export function discardOtherClosedEditor(accountId: string) {
  if (closedEditor?.accountId !== accountId) closedEditor = null;
}
export function registerEditorCapture(capture: () => EditorState | null) {
  captureEditor = capture;
  return () => {
    if (captureEditor === capture) captureEditor = null;
  };
}
export function captureClosedEditor(accountId: string) {
  let value = captureEditor?.();
  const incomeTax = captureTax?.();
  if (incomeTax)
    value = {
      ...(value ?? {
        version: 1,
        invoice: null,
        contact: null,
        payment: null,
        profile: null,
        invoices: [],
        contacts: [],
        payments: [],
        selectedInvoiceId: '',
        selectedContactId: '',
        selectedPaymentId: '',
        invoiceDirty: false,
        contactDirty: false,
        paymentDirty: false,
      }),
      screen: 'incomeTax',
      incomeTax,
    };
  closedEditor = value ? { accountId, value: structuredClone(value) } : null;
}
export function takeClosedEditor(accountId: string) {
  const value = closedEditor?.accountId === accountId ? closedEditor.value : null;
  closedEditor = null;
  return value;
}
export function discardClosedEditor() {
  closedEditor = null;
}
let pendingEditor = false;
export function setEditorPending(pending: boolean) {
  pendingEditor = pending;
}
export function hasPendingEditor() {
  return pendingEditor;
}
