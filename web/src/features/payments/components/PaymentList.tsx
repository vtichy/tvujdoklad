import { formatDateForUi } from '../../../shared/lib/dates';
import { formatMoney } from '../../../shared/lib/money';
import { Icon } from '../../../shared/ui/Icon';
import { ListPaneToggle } from '../../../shared/ui/ListPaneToggle';
import { VirtualRows } from '../../../shared/ui/VirtualRows';
import type { PaymentEditorState } from '../hooks/usePaymentEditor';
import { paymentListInvoiceLabel } from '../model/payments';

interface PaymentListProps {
  payments: PaymentEditorState;
}

export function PaymentList({ payments }: PaymentListProps) {
  return (
    <div className="pane-list">
      <ListPaneToggle
        collapsed={payments.listCollapsed}
        onToggle={payments.toggleList}
        placement="rail"
      />
      <div className="pane-list-body">
        <div className="section-head pane-list-head">
          <h3>Úhrady</h3>
          <span className="list-count" aria-hidden="true">
            {payments.visible.length}
          </span>
          <ListPaneToggle
            collapsed={payments.listCollapsed}
            onToggle={payments.toggleList}
            placement="header"
          />
        </div>
        <div className="toolbar pane-actions">
          <button type="button" className="btn btn-primary" onClick={() => payments.create()}>
            <Icon name="plus" size={16} />
            Nová úhrada
          </button>
        </div>
        <label className="list-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            placeholder="Hledat číslo dokladu, partnera nebo poznámku"
            aria-label="Hledat v úhradách"
            value={payments.search}
            onChange={(e) => payments.setSearch(e.target.value)}
          />
        </label>
        <VirtualRows
          items={payments.visible}
          itemKey={(payment) => payment.id}
          renderRow={(payment, row) => {
            const invoice = payments.invoiceById.get(payment.invoiceId);
            const refund = invoice?.documentType === 'creditNote';
            return (
              <div
                {...row}
                key={payment.id}
                role="button"
                tabIndex={0}
                aria-current={payments.resolvedId === payment.id ? 'true' : undefined}
                className={`list-item list-item--settled ${payments.resolvedId === payment.id ? 'selected' : ''}`}
                onClick={() => payments.select(payment.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    payments.select(payment.id);
                  }
                }}
              >
                <div className="list-item-main">
                  <strong>{paymentListInvoiceLabel(payment, invoice) || 'Nová úhrada'}</strong>
                  <span>
                    {refund ? 'Vratka' : 'Příjem'}
                    {payment.note ? ` · ${payment.note}` : ''}
                  </span>
                </div>
                <div className="list-item-side">
                  <strong>{invoice ? formatMoney(payment.amount, invoice.currency) : ''}</strong>
                  <span>{formatDateForUi(payment.paymentDate) || 'Bez data'}</span>
                </div>
              </div>
            );
          }}
        >
          {payments.visible.length === 0 && (
            <div className="list-empty" role="status">
              {payments.hasStoredOrDraftPayments ? (
                <>
                  <strong>Hledání nic nenašlo.</strong>
                  <p>Zkuste jiný výraz.</p>
                </>
              ) : (
                <>
                  <strong>Zatím tu nejsou žádné úhrady.</strong>
                  <p>
                    Úhradu zapíšete tlačítkem Nová úhrada, nebo přímo na faktuře tlačítkem Zapsat
                    úhradu.
                  </p>
                </>
              )}
            </div>
          )}
        </VirtualRows>
      </div>
    </div>
  );
}
