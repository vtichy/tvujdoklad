import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { LedgerData, LedgerInvoice } from '@tvujdoklad/core/types';
import type { EditorController, WorkingRecord } from '../../../shared/editor/useEditorController';
import { resolveInvoiceId, visibleInvoices, type DocumentList } from '../model/invoiceList';

interface InvoiceListOptions {
  editors: EditorController;
  record: WorkingRecord<LedgerInvoice>;
  data: LedgerData;
  /** The document list on screen, or null while another screen is shown. */
  list: DocumentList | null;
  detailFirst: boolean;
}

export type InvoiceListState = ReturnType<typeof useInvoiceList>;

/** The documents listed on a document screen and the one selected for editing. */
export function useInvoiceList({ editors, record, data, list, detailFirst }: InvoiceListOptions) {
  const { selectedId, value: draft, localDrafts } = record;
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  /** The user hides the list to edit at full width; only an open document keeps it hidden. */
  const [listCollapsed, setListCollapsed] = useState(false);

  useEffect(() => {
    setSearch('');
    if (!list) setListCollapsed(false);
  }, [list]);

  useEffect(() => {
    if (list && !draft && listCollapsed) setListCollapsed(false);
  }, [list, draft, listCollapsed]);

  const visible = useMemo(
    () =>
      visibleInvoices({
        invoices: data.invoices,
        localDrafts,
        draft,
        search: deferredSearch,
        list,
      }),
    [data.invoices, localDrafts, draft, deferredSearch, list],
  );
  const resolvedId = resolveInvoiceId(selectedId, visible, detailFirst);

  const select = (id: string): boolean => {
    if (
      id !== resolvedId &&
      editors.current.invoice.dirty &&
      !window.confirm('Zahodit neuložené změny dokladu?')
    )
      return false;
    const invoice =
      localDrafts.find((item) => item.id === id) ?? data.invoices.find((item) => item.id === id);
    editors.select('invoice', id, invoice ?? null);
    return true;
  };

  const backToList = () => {
    if (editors.current.invoice.dirty && !window.confirm('Zahodit neuložené změny dokladu?'))
      return;
    editors.discard('invoice');
    setListCollapsed(false);
    window.scrollTo({ top: 0 });
  };

  return {
    search,
    setSearch,
    listCollapsed,
    toggleList: () => setListCollapsed((collapsed) => !collapsed),
    expandList: () => setListCollapsed(false),
    visible,
    resolvedId,
    select,
    backToList,
  };
}
