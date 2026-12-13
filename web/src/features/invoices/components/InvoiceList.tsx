import type { ReactNode } from 'react';
import type { LedgerData, LedgerInvoice } from '@tvujdoklad/core/types';
import { calendarDateToIsoStorage, formatDateForUi } from '../../../shared/lib/dates';
import { formatMoney } from '../../../shared/lib/money';
import { Icon } from '../../../shared/ui/Icon';
import { ListPaneToggle } from '../../../shared/ui/ListPaneToggle';
import { VirtualRows, type VirtualRowProps } from '../../../shared/ui/VirtualRows';
import type { InvoiceListState } from '../hooks/useInvoiceList';
import {
  documentListTitles,
  invoiceListItemClassName,
  invoiceListStatus,
  type DocumentList,
} from '../model/invoiceList';

const newDocumentLabels: Record<DocumentList, string> = {
  issued: 'Vystavit fakturu',
  received: 'Nová faktura',
  receipts: 'Nová účtenka',
};

const emptyHints: Record<DocumentList, string> = {
  issued:
    'První fakturu vytvoříte tlačítkem Vystavit fakturu. Odběratele najdete v ARES podle názvu nebo IČO.',
  received: 'Přijatou fakturu zapíšete tlačítkem Nová faktura a přiložíte k ní originál.',
  receipts: 'Účtenku zapíšete tlačítkem Nová účtenka a přiložíte k ní fotografii nebo PDF.',
};

interface InvoiceListProps {
  list: DocumentList;
  invoices: InvoiceListState;
  data: LedgerData;
  onCreate: () => void;
  /** Rendered next to the create button. */
  importAction: ReactNode;
}

export function InvoiceList({ list, invoices, data, onCreate, importAction }: InvoiceListProps) {
  const searching = Boolean(invoices.search.trim());
  const today = calendarDateToIsoStorage(new Date());
  return (
    <div className="pane-list">
      <ListPaneToggle
        collapsed={invoices.listCollapsed}
        onToggle={invoices.toggleList}
        placement="rail"
      />
      <div className="pane-list-body">
        <div className="section-head pane-list-head">
          <h3>{documentListTitles[list]}</h3>
          <span className="list-count" aria-hidden="true">
            {invoices.visible.length}
          </span>
          <ListPaneToggle
            collapsed={invoices.listCollapsed}
            onToggle={invoices.toggleList}
            placement="header"
          />
        </div>
        <div className="toolbar pane-actions">
          <button type="button" className="btn btn-primary" onClick={onCreate}>
            <Icon name="plus" size={16} />
            {newDocumentLabels[list]}
          </button>
          {importAction}
        </div>
        <label className="list-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            placeholder="Hledat číslo, partnera nebo popis"
            aria-label="Hledat v dokladech"
            value={invoices.search}
            onChange={(e) => invoices.setSearch(e.target.value)}
          />
        </label>

        <VirtualRows
          className="invoice-list-results"
          items={invoices.visible}
          itemKey={(invoice) => invoice.id}
          renderRow={(invoice, row) => (
            <InvoiceListItem
              key={invoice.id}
              row={row}
              invoice={invoice}
              list={list}
              data={data}
              today={today}
              selected={invoices.resolvedId === invoice.id}
              onSelect={invoices.select}
            />
          )}
        >
          {invoices.visible.length === 0 && (
            <div className="list-empty" role="status">
              <strong>
                {searching ? 'Hledání nenašlo žádný doklad.' : 'Zatím tu nejsou žádné doklady.'}
              </strong>
              <p>
                {searching ? 'Zkuste jiné číslo, název partnera nebo popis.' : emptyHints[list]}
              </p>
              {searching && (
                <button type="button" className="btn" onClick={() => invoices.setSearch('')}>
                  Zrušit hledání
                </button>
              )}
            </div>
          )}
        </VirtualRows>
      </div>
    </div>
  );
}

interface InvoiceListItemProps {
  row: VirtualRowProps;
  invoice: LedgerInvoice;
  list: DocumentList;
  data: LedgerData;
  today: string;
  selected: boolean;
  onSelect: (id: string) => void;
}

function InvoiceListItem({
  row,
  invoice,
  list,
  data,
  today,
  selected,
  onSelect,
}: InvoiceListItemProps) {
  const status = invoice.kind === 'issued' ? invoiceListStatus(data, invoice, today) : null;
  return (
    <div
      {...row}
      role="button"
      tabIndex={0}
      aria-current={selected ? 'true' : undefined}
      className={invoiceListItemClassName(invoice, list, selected)}
      onClick={() => onSelect(invoice.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(invoice.id);
        }
      }}
    >
      <div className="list-item-main">
        <strong>
          {invoice.documentType === 'creditNote' ? 'Dobropis · ' : ''}
          {invoice.number || 'Bez čísla'}
        </strong>
        <span>{invoice.partnerName || invoice.description || 'Bez partnera'}</span>
      </div>
      <div className="list-item-side">
        <strong>{formatMoney(invoice.totalWithVat, invoice.currency)}</strong>
        <span>{formatDateForUi(invoice.issueDate)}</span>
      </div>
      {status && (
        <div className="list-item-status invoice-payment-state">
          <span className={`chip ${status.tone === 'neutral' ? '' : status.tone}`}>
            {status.label}
          </span>
          {status.detail && <span>{status.detail}</span>}
        </div>
      )}
    </div>
  );
}
