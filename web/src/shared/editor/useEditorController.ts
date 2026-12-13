import { useState, useSyncExternalStore } from 'react';
import type { Contact, LedgerData, LedgerInvoice, LedgerPayment } from '@tvujdoklad/core/types';
import type { EditorState } from '../vault/editor-recovery';

export const LOCAL_DRAFT_ID_PREFIX = 'local:';
export const isLocalDraftId = (id: string) => id.startsWith(LOCAL_DRAFT_ID_PREFIX);
export const makeLocalDraftId = () => `${LOCAL_DRAFT_ID_PREFIX}${crypto.randomUUID()}`;
export const invoiceScreen = (invoice: LedgerInvoice) =>
  invoice.kind === 'issued'
    ? 'issued'
    : invoice.documentType === 'receipt'
      ? 'receipts'
      : 'received';

type Records = { invoice: LedgerInvoice; contact: Contact; payment: LedgerPayment };
type EditorKind = keyof Records;
type EditorRecords = { [K in EditorKind]: WorkingRecord<Records[K]> };
type Workspace = EditorRecords & {
  savingPaymentId: string | null;
};
export interface WorkingRecord<T> {
  selectedId: string;
  value: T | null;
  baseline: T | null;
  localDrafts: T[];
  dirty: boolean;
}
const emptyRecord = <T>(): WorkingRecord<T> => ({
  selectedId: '',
  value: null,
  baseline: null,
  localDrafts: [],
  dirty: false,
});
const emptyWorkspace = (): Workspace => ({
  savingPaymentId: null,
  invoice: emptyRecord(),
  contact: emptyRecord(),
  payment: emptyRecord(),
});
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Owns working records; every transition publishes synchronously for pending async callbacks. */
export class EditorController {
  private workspace = emptyWorkspace();
  get current() {
    return this.workspace;
  }
  private listeners = new Set<() => void>();
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  snapshot = () => this.current;
  private publish(next: Workspace) {
    this.workspace = next;
    for (const listener of this.listeners) listener();
  }
  private replace<K extends EditorKind>(kind: K, record: WorkingRecord<Records[K]>) {
    this.publish({ ...this.current, [kind]: record });
  }
  private record<K extends EditorKind>(kind: K): WorkingRecord<Records[K]> {
    const records: EditorRecords = this.current;
    return records[kind];
  }

  edit<K extends EditorKind>(kind: K, patch: Partial<Records[K]>) {
    const record = this.record(kind);
    if (!record.value || (kind === 'payment' && record.value.id === this.current.savingPaymentId))
      return;
    const value = { ...record.value, ...patch };
    this.replace(kind, { ...record, value, dirty: !same(value, record.baseline) });
  }

  start<K extends EditorKind>(kind: K, value: Records[K], dirty = false) {
    const record = this.record(kind);
    // A document section has one ordinary new draft; credit notes may coexist.
    const localDrafts = record.localDrafts.filter((item) => {
      if (item.id === value.id) return false;
      if (kind !== 'invoice') return true;
      const invoice = value as LedgerInvoice;
      const existing = item as LedgerInvoice;
      return (
        invoice.documentType === 'creditNote' ||
        existing.kind !== invoice.kind ||
        existing.documentType !== invoice.documentType
      );
    });
    this.replace(kind, {
      selectedId: value.id,
      value: structuredClone(value),
      baseline: dirty ? null : structuredClone(value),
      localDrafts: [value, ...localDrafts],
      dirty,
    });
  }

  select<K extends EditorKind>(kind: K, id: string, value: Records[K] | null) {
    const record = this.record(kind);
    if (record.value?.id === id) {
      this.replace(kind, { ...record, selectedId: id });
      return;
    }
    const discarded =
      record.dirty && record.value && isLocalDraftId(record.value.id) ? record.value.id : null;
    this.replace(kind, {
      selectedId: id,
      value: structuredClone(value),
      baseline: structuredClone(value),
      dirty: false,
      localDrafts: record.localDrafts.filter((item) => item.id !== discarded),
    });
  }

  discard<K extends EditorKind>(kind: K, persisted: Records[K] | null = null) {
    const record = this.record(kind);
    const localId = record.value && isLocalDraftId(record.value.id) ? record.value.id : null;
    this.replace(kind, {
      selectedId: persisted?.id ?? '',
      value: structuredClone(persisted),
      baseline: structuredClone(persisted),
      dirty: false,
      localDrafts: record.localDrafts.filter((item) => item.id !== localId),
    });
  }

  removed(kind: EditorKind, id: string) {
    const record = this.current[kind];
    if (record.value?.id === id || record.selectedId === id) this.discard(kind);
    else
      this.replace(kind, {
        ...record,
        localDrafts: record.localDrafts.filter((item) => item.id !== id),
      });
  }

  beginPaymentSave(id: string) {
    if (this.current.savingPaymentId) return false;
    this.publish({ ...this.current, savingPaymentId: id });
    return true;
  }

  finishPaymentSave(id: string) {
    if (this.current.savingPaymentId === id)
      this.publish({ ...this.current, savingPaymentId: null });
  }

  saved<K extends 'invoice' | 'contact'>(kind: K, submitted: Records[K], saved: Records[K]) {
    const record = this.record(kind);
    const localDrafts = record.localDrafts.filter((item) => item.id !== submitted.id);
    // A response must never replace another selection or edits made while saving.
    if (record.value !== submitted) {
      if (record.value?.id === submitted.id) {
        const value = { ...saved };
        for (const key of Object.keys(record.value) as (keyof Records[K])[]) {
          if (key === 'id' || key === 'localRevision') continue;
          if (!same(record.value[key], submitted[key])) value[key] = record.value[key];
        }
        this.replace(kind, {
          ...record,
          selectedId: saved.id,
          value,
          baseline: structuredClone(saved),
          localDrafts,
          dirty: !same(value, saved),
        });
      } else {
        this.replace(kind, {
          ...record,
          localDrafts,
        });
      }
      return;
    }
    this.replace(kind, {
      selectedId: saved.id,
      value: structuredClone(saved),
      baseline: structuredClone(saved),
      localDrafts,
      dirty: false,
    });
  }

  updateAttachments(invoiceId: string, attachments: LedgerInvoice['attachments']) {
    const record = this.current.invoice;
    if (record.value?.id !== invoiceId) return;
    this.replace('invoice', {
      ...record,
      value: { ...record.value, attachments },
      baseline: record.baseline ? { ...record.baseline, attachments } : null,
    });
  }

  reconcile(data: LedgerData, ids: { invoice: string; contact: string; payment: string }) {
    const next = { ...this.current };
    const invoice = this.current.invoice;
    const contact = this.current.contact;
    const payment = this.current.payment;
    const invoiceSource =
      invoice.localDrafts.find((item) => item.id === ids.invoice) ??
      data.invoices.find((item) => item.id === ids.invoice);
    const contactSource =
      contact.localDrafts.find((item) => item.id === ids.contact) ??
      data.contacts.find((item) => item.id === ids.contact) ??
      null;
    const paymentSource = payment.localDrafts.find((item) => item.id === ids.payment) ?? null;
    const invoiceValue = invoiceSource ?? null;
    if (!invoice.dirty && !same(invoice.value, invoiceValue))
      next.invoice = {
        ...invoice,
        value: structuredClone(invoiceValue),
        baseline: structuredClone(invoiceValue),
      };
    if (!contact.dirty && !same(contact.value, contactSource))
      next.contact = {
        ...contact,
        value: structuredClone(contactSource),
        baseline: structuredClone(contactSource),
      };
    if (!payment.dirty && !same(payment.value, paymentSource))
      next.payment = {
        ...payment,
        value: structuredClone(paymentSource),
        baseline: structuredClone(paymentSource),
      };
    if (next.invoice !== invoice || next.contact !== contact || next.payment !== payment)
      this.publish(next);
  }

  leave(screen: string, next: string) {
    if (screen === 'issued' || screen === 'received' || screen === 'receipts') {
      this.publish({
        ...this.current,
        invoice: {
          ...emptyRecord<LedgerInvoice>(),
          localDrafts: this.current.invoice.localDrafts.filter(
            (invoice) => invoiceScreen(invoice) !== screen,
          ),
        },
      });
    } else if (screen === 'contacts' && this.current.contact.dirty) this.discard('contact');
    else if (screen === 'payments' && this.current.payment.dirty) this.discard('payment');
    if (next !== 'payments' && this.current.payment.selectedId) this.select('payment', '', null);
  }

  recover(value: EditorState) {
    const recovered = <T>(
      item: T | null,
      selectedId: string,
      localDrafts: T[],
      dirty: boolean,
    ): WorkingRecord<T> => ({
      value: item,
      selectedId,
      localDrafts,
      dirty: !!item && dirty,
      baseline: dirty ? null : structuredClone(item),
    });
    this.publish({
      savingPaymentId: null,
      invoice: recovered(
        value.invoice,
        value.selectedInvoiceId,
        value.invoices,
        value.invoiceDirty,
      ),
      contact: recovered(
        value.contact,
        value.selectedContactId,
        value.contacts,
        value.contactDirty,
      ),
      payment: recovered(
        value.payment,
        value.selectedPaymentId,
        value.payments,
        value.paymentDirty,
      ),
    });
  }

  recovery(
    screen: string,
    profile: EditorState['profile'],
    workspace = this.current,
  ): EditorState | null {
    const { invoice, contact, payment } = workspace;
    if (
      !profile &&
      ![invoice, contact, payment].some((record) => record.dirty || record.localDrafts.length)
    )
      return null;
    return {
      version: 1,
      screen,
      profile,
      invoice: invoice.value,
      contact: contact.value,
      payment: payment.value,
      invoices: invoice.localDrafts,
      contacts: contact.localDrafts,
      payments: payment.localDrafts,
      selectedInvoiceId: invoice.selectedId,
      selectedContactId: contact.selectedId,
      selectedPaymentId: payment.selectedId,
      invoiceDirty: invoice.dirty,
      contactDirty: contact.dirty,
      paymentDirty: payment.dirty,
    };
  }

  reset() {
    this.publish(emptyWorkspace());
  }
}

export function useEditorController() {
  const [controller] = useState(() => new EditorController());
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot);
  return { editors: controller, state };
}
