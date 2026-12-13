import { isIssuedEuService } from '@tvujdoklad/core/ledger';
import type {
  AppIssuerProfile,
  Contact,
  DocumentType,
  InvoiceCurrency,
  InvoiceLanguage,
  LedgerInvoice,
} from '@tvujdoklad/core/types';
import { formatContactOptionLabel } from '../../../shared/ledger/invoice-helpers';
import { CzechDateInput } from '../../../shared/ui/CzechDateInput';
import {
  documentTypePatch,
  invoiceLanguagePatch,
  issuedVatRegimePatch,
  printedPartner,
  taxableDateLabel,
} from '../model/invoiceEditor';
import { HintedField } from './HintedField';
import { InvoiceExtraFields } from './InvoiceExtraFields';
import { InvoiceVatFields } from './InvoiceVatFields';

interface InvoiceDetailsFieldsProps {
  invoice: LedgerInvoice;
  contacts: Contact[];
  /** The owner's current details, which a saved invoice may no longer match. */
  issuer: AppIssuerProfile;
  defaultVatRatePercent: number;
  /** The profile text above the lines; an own text opens the rarely used fields. */
  defaultTextBeforeLines: string;
  onChange: (patch: Partial<LedgerInvoice>) => void;
  onLinkContact: (contact: Contact) => void;
}

/** The document itself, its dates and payment data; rarely used fields sit in a disclosure. */
export function InvoiceDetailsFields({
  invoice: inv,
  contacts,
  issuer,
  defaultVatRatePercent,
  defaultTextBeforeLines,
  onChange,
  onLinkContact,
}: InvoiceDetailsFieldsProps) {
  const showVat = inv.vatPayer;
  const isReceipt = inv.documentType === 'receipt';
  const isCreditNote = inv.documentType === 'creditNote';
  // A saved document keeps the partner and supplier it was saved with until told otherwise.
  const contact = contacts.find((item) => item.id === inv.partnerId);
  const partnerChanged =
    inv.partner && contact && printedPartner(inv.partner) !== printedPartner(contact);
  const issuerChanged =
    inv.issuer &&
    (Object.keys(issuer) as (keyof AppIssuerProfile)[]).some(
      (field) => inv.issuer![field] !== issuer[field],
    );
  return (
    <>
      <section className="editor-section" aria-labelledby="invoice-document-title">
        <h4 id="invoice-document-title" className="editor-section-title">
          Doklad
        </h4>
        <div className="form-grid">
          <label>
            Typ dokladu
            <select
              value={inv.documentType}
              onChange={(event) =>
                onChange(documentTypePatch(inv, event.target.value as DocumentType))
              }
            >
              <option value="invoice">Faktura</option>
              {inv.kind === 'received' && <option value="receipt">Účtenka</option>}
              <option value="creditNote">Dobropis</option>
            </select>
          </label>
          <label>
            {isReceipt ? 'Číslo dokladu' : 'Číslo'}
            <input
              maxLength={60}
              value={inv.number}
              placeholder={inv.kind === 'issued' ? 'Přidělí se při uložení' : 'Číslo z dokladu'}
              onChange={(e) => onChange({ number: e.target.value })}
            />
          </label>
          <label className="full">
            {inv.kind === 'issued' ? 'Odběratel' : 'Dodavatel'}
            <select
              value={inv.partnerId}
              onChange={(e) => {
                const contact = contacts.find((item) => item.id === e.target.value);
                if (contact) onLinkContact(contact);
              }}
            >
              {!inv.partnerId && <option value="">Vyberte kontakt</option>}
              {[...contacts]
                .sort((a, b) => a.companyName.localeCompare(b.companyName, 'cs'))
                .map((contact) => (
                  <option key={contact.id} value={contact.id}>
                    {formatContactOptionLabel(contact, showVat)}
                  </option>
                ))}
            </select>
          </label>
          {partnerChanged && (
            <p className="full invoice-related-note">
              Na dokladu je: {printedPartner(inv.partner!)}. Kontakt má novější údaje.{' '}
              <button
                type="button"
                className="text-button"
                onClick={() => onChange({ partner: null })}
              >
                Použít aktuální údaje kontaktu
              </button>
            </p>
          )}
          {issuerChanged && (
            <p className="full invoice-related-note">
              Vaše údaje na faktuře se liší od Profilu.{' '}
              <button
                type="button"
                className="text-button"
                onClick={() => onChange({ issuer: null })}
              >
                Použít aktuální údaje z Profilu
              </button>
            </p>
          )}
          <label className="full">
            Popis
            <input
              maxLength={2000}
              value={inv.description}
              onChange={(e) => onChange({ description: e.target.value })}
            />
          </label>
        </div>
      </section>

      <section className="editor-section" aria-labelledby="invoice-dates-title">
        <h4 id="invoice-dates-title" className="editor-section-title">
          {isReceipt ? 'Datum a měna' : 'Data a platba'}
        </h4>
        <div className="form-grid form-grid--compact">
          <label>
            Datum vystavení
            <CzechDateInput
              key={`${inv.id}:issueDate`}
              value={inv.issueDate}
              onChange={(iso) => onChange({ issueDate: iso })}
            />
          </label>
          {showVat && !isCreditNote && (
            <HintedField
              hintLabel="Co je datum plnění"
              hint="Den, kdy jste službu poskytli nebo zboží dodali, u přijatého dokladu den, kdy ho poskytl dodavatel. Vydaný doklad podle něj patří do období DPH; přijatý doklad s odpočtem podle pozdějšího z data přijetí a data plnění."
            >
              <label>
                {taxableDateLabel(inv)}
                <CzechDateInput
                  key={`${inv.id}:taxableDate`}
                  value={inv.taxableDate}
                  onChange={(iso) => onChange({ taxableDate: iso })}
                />
              </label>
            </HintedField>
          )}
          {showVat && inv.kind === 'received' && (
            <label>
              Datum přijetí dokladu
              <CzechDateInput
                key={`${inv.id}:receivedDate`}
                value={inv.receivedDate}
                onChange={(iso) => onChange({ receivedDate: iso })}
              />
            </label>
          )}
          {!isReceipt && (
            <label>
              Splatnost
              <CzechDateInput
                key={`${inv.id}:dueDate`}
                value={inv.dueDate}
                onChange={(iso) => onChange({ dueDate: iso })}
              />
            </label>
          )}
          {!isReceipt && (
            <HintedField
              hintLabel="Co je variabilní symbol"
              hint="Číslo, podle kterého platbu poznáte na výpisu z účtu. Obvykle je stejné jako číslo faktury. U vydané faktury se tiskne i do platebního QR kódu."
            >
              <label>
                Variabilní symbol
                <input
                  inputMode="numeric"
                  value={inv.variableSymbol}
                  onChange={(e) => onChange({ variableSymbol: e.target.value })}
                />
              </label>
            </HintedField>
          )}
          {(inv.kind === 'received' || isIssuedEuService(inv)) && (
            <label>
              Měna
              <select
                value={inv.currency}
                onChange={(e) => onChange({ currency: e.target.value as InvoiceCurrency })}
              >
                <option value="CZK">Kč</option>
                <option value="EUR">€</option>
                <option value="PLN">zł</option>
                <option value="USD">$</option>
              </select>
            </label>
          )}
          {inv.kind === 'issued' && (
            <label>
              Jazyk PDF
              <select
                value={inv.language}
                onChange={(e) =>
                  onChange(
                    invoiceLanguagePatch(
                      inv,
                      e.target.value as InvoiceLanguage,
                      defaultTextBeforeLines,
                    ),
                  )
                }
              >
                <option value="cs">Čeština</option>
                <option value="en">Angličtina</option>
              </select>
            </label>
          )}
          {showVat && inv.kind === 'issued' && !isCreditNote && (
            <HintedField
              hintLabel="Jak zvolit režim DPH"
              hint="Tuzemské plnění fakturujete v korunách s českou DPH. Službu pro podnikatele s DIČ jiné země EU fakturujete bez DPH (§ 9 odst. 1 zákona o DPH); faktura vstoupí do řádku 21 přiznání a do souhrnného hlášení. Po zvolení se měna změní na eura a jazyk PDF na angličtinu, obojí můžete upravit."
            >
              <label>
                Režim DPH
                <select
                  value={inv.vatRegime === 'euService' ? 'euService' : 'standard'}
                  onChange={(e) =>
                    onChange(
                      issuedVatRegimePatch(
                        inv,
                        e.target.value as 'standard' | 'euService',
                        defaultVatRatePercent,
                        defaultTextBeforeLines,
                      ),
                    )
                  }
                >
                  <option value="standard">Tuzemské plnění</option>
                  <option value="euService">Služba do EU, daň odvede zákazník</option>
                </select>
              </label>
            </HintedField>
          )}
          {showVat && inv.kind === 'received' && (
            <InvoiceVatFields invoice={inv} onChange={onChange} />
          )}
        </div>
        <InvoiceExtraFields
          key={inv.id}
          invoice={inv}
          defaultTextBeforeLines={defaultTextBeforeLines}
          onChange={onChange}
        />
      </section>
    </>
  );
}
