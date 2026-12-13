import { isLocalDraftId } from '../../../shared/editor/useEditorController';
import { formatDateForUi } from '../../../shared/lib/dates';
import { CzechDateInput } from '../../../shared/ui/CzechDateInput';
import { IconArrowLeft, IconSave, IconTrash, IconUndo } from '../../../shared/ui/editorIcons';
import { Icon } from '../../../shared/ui/Icon';
import { formatMoney } from '../../../shared/lib/money';
import type { PaymentEditorState } from '../hooks/usePaymentEditor';
import { advancePaymentTaxableDate, paymentInvoiceLabel } from '../model/payments';

interface PaymentEditorProps {
  payments: PaymentEditorState;
  vatPayer: boolean;
}

export function PaymentEditor({ payments, vatPayer }: PaymentEditorProps) {
  const { selected, draft, dirty, savingPaymentId } = payments;
  const writingNew = selected !== null && isLocalDraftId(selected.id) && draft !== null;

  if (!selected)
    return (
      <div className="empty-state editor-placeholder">
        <span className="empty-state-icon">
          <Icon name="payments" />
        </span>
        <p>Vyberte úhradu ze seznamu, nebo zapište novou.</p>
      </div>
    );
  const paidInvoice = payments.invoiceById.get(selected.invoiceId);
  const advanceTaxableDate =
    writingNew && draft ? advancePaymentTaxableDate(draft, payments.invoiceById) : null;

  return (
    <div className="card editor-card">
      <button
        type="button"
        className="text-button invoice-mobile-back"
        onClick={payments.backToList}
      >
        <IconArrowLeft />
        Úhrady
      </button>
      <div className="section-head editor-head">
        <h3 className="invoice-editor-title">
          {isLocalDraftId(selected.id) ? 'Nová úhrada' : 'Úhrada'}
          {draft && isLocalDraftId(draft.id) ? <span className="badge-draft">Koncept</span> : null}
        </h3>
        <div className="toolbar" role="toolbar" aria-label="Úpravy úhrady">
          {writingNew ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={savingPaymentId !== null}
                onClick={() => void payments.save()}
              >
                <IconSave />
                Uložit
              </button>
              {dirty ? (
                <button type="button" className="btn" onClick={() => payments.cancel()}>
                  <IconUndo />
                  Zrušit
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void payments.remove()}
              >
                <IconTrash />
                Smazat
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-danger" onClick={() => void payments.remove()}>
              <IconTrash />
              Smazat
            </button>
          )}
        </div>
      </div>
      {writingNew && draft ? (
        <>
          <p className="page-lead payment-lead">
            Zapište celou zbývající částku, nebo jen její část. U dobropisu zapisujete vrácení
            peněz.{' '}
            {vatPayer && 'Do období DPH doklad patří podle data plnění, ne podle data úhrady.'}
          </p>
          <fieldset className="form-grid payment-form" disabled={savingPaymentId === draft.id}>
            <label className="full">
              Doklad
              <select
                value={draft.invoiceId}
                onChange={(e) => payments.chooseInvoice(e.target.value)}
              >
                <option value="">Vyberte doklad</option>
                {payments.payable.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.documentType === 'creditNote' ? 'Vratka · ' : 'Příjem · '}
                    {inv.number || inv.id} · {inv.partnerName || inv.description || '-'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Datum úhrady
              <CzechDateInput
                key={draft.id}
                value={draft.paymentDate}
                onChange={(iso) => payments.patch({ paymentDate: iso })}
              />
            </label>
            <label>
              Částka úhrady
              <input
                type="number"
                step="0.01"
                value={draft.amount === 0 ? '' : draft.amount}
                placeholder="Částka v měně dokladu"
                onChange={(event) =>
                  payments.patch({
                    amount: event.target.value === '' ? 0 : Number(event.target.value),
                  })
                }
              />
            </label>
            <label className="full">
              Poznámka (nepovinná)
              <input
                value={draft.note}
                onChange={(e) => payments.patch({ note: e.target.value })}
                placeholder="např. bankovní převod"
              />
            </label>
          </fieldset>
          {advanceTaxableDate && (
            <div className="notice warning" role="status">
              <p>
                Datum úhrady je před datem plnění dokladu ({formatDateForUi(advanceTaxableDate)}).
                Přijaté zálohy aplikace do přiznání k DPH nezahrnuje. Po uložení této úhrady proto
                nepůjde vypočítat DPH za období úhrady ani za období plnění.
              </p>
            </div>
          )}
        </>
      ) : (
        <dl className="invoice-at-a-glance payment-facts">
          <div>
            <dt>Částka</dt>
            <dd>{paidInvoice ? formatMoney(selected.amount, paidInvoice.currency) : 'Neznámá'}</dd>
          </div>
          <div>
            <dt>Datum</dt>
            <dd>{formatDateForUi(selected.paymentDate)}</dd>
          </div>
          <div className="payment-facts-wide">
            <dt>Faktura</dt>
            <dd>{paymentInvoiceLabel(selected, paidInvoice)}</dd>
          </div>
          {selected.note && (
            <div className="payment-facts-wide">
              <dt>Poznámka</dt>
              <dd>{selected.note}</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}
