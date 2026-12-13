import { useDeferredValue, useMemo, useState } from 'react';
import { remaining } from '@tvujdoklad/core/ledger';
import type { LedgerData, LedgerPayment } from '@tvujdoklad/core/types';
import {
  isLocalDraftId,
  makeLocalDraftId,
  type EditorController,
  type WorkingRecord,
} from '../../../shared/editor/useEditorController';
import { apiDeletePayment, apiPostPayment } from '../../../shared/ledger/store';
import { calendarDateToIsoStorage } from '../../../shared/lib/dates';
import {
  payableInvoices,
  paymentDraftProblem,
  resolvePaymentId,
  visiblePayments,
} from '../model/payments';

interface PaymentEditorOptions {
  editors: EditorController;
  record: WorkingRecord<LedgerPayment>;
  /** The payment whose save is in progress; it cannot be edited meanwhile. */
  savingPaymentId: string | null;
  data: LedgerData;
  detailFirst: boolean;
  refreshLedger: () => Promise<void>;
  onMessage: (message: string) => void;
}

export type PaymentEditorState = ReturnType<typeof usePaymentEditor>;

/** The payment list and a new payment being written. Stored payments are read-only. */
export function usePaymentEditor({
  editors,
  record,
  savingPaymentId,
  data,
  detailFirst,
  refreshLedger,
  onMessage,
}: PaymentEditorOptions) {
  const { selectedId, value: draft, dirty, localDrafts } = record;
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [listCollapsed, setListCollapsed] = useState(false);

  const invoiceById = useMemo(
    () => new Map(data.invoices.map((invoice) => [invoice.id, invoice])),
    [data.invoices],
  );
  const visible = useMemo(
    () =>
      visiblePayments({
        payments: data.payments,
        localDrafts,
        draft,
        search: deferredSearch,
        invoiceById,
      }),
    [data.payments, invoiceById, localDrafts, deferredSearch, draft],
  );
  const payable = useMemo(() => payableInvoices(data.invoices), [data.invoices]);
  const resolvedId = resolvePaymentId(selectedId, visible, detailFirst);
  const selected = visible.find((payment) => payment.id === resolvedId) ?? null;

  const select = (id: string) => {
    if (
      id !== resolvedId &&
      editors.current.payment.dirty &&
      !window.confirm('Zahodit neuložený koncept úhrady?')
    )
      return;
    editors.select('payment', id, localDrafts.find((item) => item.id === id) ?? null);
  };

  const create = () => {
    editors.start('payment', {
      id: makeLocalDraftId(),
      invoiceId: '',
      amount: 0,
      paymentDate: calendarDateToIsoStorage(new Date()),
      note: '',
    });
  };

  const patch = (change: Partial<LedgerPayment>) => editors.edit('payment', change);

  /** Choosing a document prefills what remains to be paid on it. */
  const chooseInvoice = (invoiceId: string) => {
    const invoice = data.invoices.find((item) => item.id === invoiceId);
    patch({ invoiceId, amount: invoice ? remaining(data, invoice) : 0 });
  };

  const save = async () => {
    const paymentDraft = editors.current.payment.value;
    if (!paymentDraft || !isLocalDraftId(paymentDraft.id)) return;
    const problem = paymentDraftProblem(paymentDraft, invoiceById);
    if (problem) {
      onMessage(problem);
      return;
    }
    if (!editors.beginPaymentSave(paymentDraft.id)) return;
    onMessage('');
    try {
      await apiPostPayment({
        invoiceId: paymentDraft.invoiceId,
        paymentDate: paymentDraft.paymentDate,
        note: paymentDraft.note ?? '',
        amount: paymentDraft.amount,
      });
      editors.removed('payment', paymentDraft.id);
      await refreshLedger();
      onMessage('Úhrada uložena.');
    } catch (e) {
      onMessage(e instanceof Error ? e.message : 'Úhradu se nepodařilo uložit.');
    } finally {
      editors.finishPaymentSave(paymentDraft.id);
    }
  };

  const cancel = () => {
    const current = editors.current.payment.value;
    if (current && isLocalDraftId(current.id) && !window.confirm('Zahodit neuložený koncept?'))
      return;
    editors.discard('payment');
  };

  const remove = async () => {
    if (!selected) return;
    if (!window.confirm('Smazat tuto úhradu? Doklad se vrátí mezi neuhrazené.')) return;
    if (isLocalDraftId(selected.id)) {
      editors.discard('payment');
      onMessage('Koncept odstraněn.');
      return;
    }
    try {
      await apiDeletePayment(selected.id);
      editors.removed('payment', selected.id);
      await refreshLedger();
      onMessage('Úhrada smazána.');
    } catch (e) {
      onMessage(e instanceof Error ? e.message : 'Smazání se nepodařilo. Zkuste to znovu.');
    }
  };

  const backToList = () => {
    if (editors.current.payment.dirty && !window.confirm('Zahodit neuložený koncept úhrady?'))
      return;
    editors.discard('payment');
    setListCollapsed(false);
    window.scrollTo({ top: 0 });
  };

  return {
    draft,
    dirty,
    savingPaymentId,
    hasStoredOrDraftPayments: data.payments.length > 0 || localDrafts.length > 0,
    search,
    setSearch,
    listCollapsed,
    toggleList: () => setListCollapsed((collapsed) => !collapsed),
    visible,
    invoiceById,
    payable,
    resolvedId,
    selected,
    select,
    create,
    patch,
    chooseInvoice,
    save,
    cancel,
    remove,
    backToList,
  };
}
