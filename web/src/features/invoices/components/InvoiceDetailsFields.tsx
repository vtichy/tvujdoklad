import { isIssuedServiceAbroad } from '@tvujdoklad/core/ledger';
import type {
  AppIssuerProfile,
  AppLedgerDefaults,
  Contact,
  DocumentType,
  InvoiceCurrency,
  InvoiceLanguage,
  LedgerData,
  LedgerInvoice,
} from '@tvujdoklad/core/types';
import { CzechDateInput } from '../../../shared/ui/CzechDateInput';
import {
  documentTypePatch,
  invoiceLanguagePatch,
  issuedVatRegimePatch,
  issuedVatRegimes,
  printedPartner,
  suppliedAfterIssue,
  taxableDateLabel,
  type IssuedVatRegime,
} from '../model/invoiceEditor';
import { HintedField } from './HintedField';
import { InvoiceExtraFields } from './InvoiceExtraFields';
import { InvoiceVatFields } from './InvoiceVatFields';
import { PartnerField } from './PartnerField';

interface InvoiceDetailsFieldsProps {
  invoice: LedgerInvoice;
  data: LedgerData;
  /** The owner's current details, which a saved invoice may no longer match. */
  issuer: AppIssuerProfile;
  /** The profile defaults; an own text above the lines opens the rarely used fields. */
  defaults: AppLedgerDefaults;
  onChange: (patch: Partial<LedgerInvoice>) => void;
  onLinkContact: (contact: Contact) => void;
}

/** The document itself, its dates and payment data; rarely used fields sit in a disclosure. */
export function InvoiceDetailsFields({
  invoice: inv,
  data,
  issuer,
  defaults,
  onChange,
  onLinkContact,
}: InvoiceDetailsFieldsProps) {
  const { defaultVatRatePercent, invoiceTextBeforeLines: defaultTextBeforeLines } = defaults;
  const showVat = inv.vatPayer;
  const isReceipt = inv.documentType === 'receipt';
  const isCreditNote = inv.documentType === 'creditNote';
  // A saved document keeps the partner and supplier it was saved with until told otherwise.
  const contact = data.contacts.find((item) => item.id === inv.partnerId);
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
          <PartnerField
            key={inv.id}
            invoice={inv}
            contacts={data.contacts}
            invoices={data.invoices}
            defaults={defaults}
            showVat={showVat}
            onChange={onChange}
            onLinkContact={onLinkContact}
          />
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
          {(inv.kind === 'received' || isIssuedServiceAbroad(inv)) && (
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
            <div className="full">
              <HintedField
                hintLabel="Jak zvolit režim DPH"
                hint="Tuzemské plnění fakturujete v korunách s českou DPH. Službu pro podnikatele s DIČ jiné země EU fakturujete bez DPH (§ 9 odst. 1 zákona o DPH); faktura vstoupí do řádku 21 přiznání a do souhrnného hlášení. Službu pro firmu mimo EU, například v USA, fakturujete také bez DPH; vstoupí do řádku 26 přiznání. Uschovejte si doklad, že je odběratel podnikatel, například jeho daňové číslo nebo výpis z rejstříku. Služba u nemovitosti, vstupné, stravování a krátkodobý pronájem vozidel mají jiná pravidla. Po zvolení služby do zahraničí se měna změní na eura nebo dolary a jazyk PDF na angličtinu, obojí můžete upravit."
              >
                <label>
                  Režim DPH
                  <select
                    value={inv.vatRegime}
                    onChange={(e) =>
                      onChange(
                        issuedVatRegimePatch(
                          inv,
                          e.target.value as IssuedVatRegime,
                          defaultVatRatePercent,
                          defaultTextBeforeLines,
                        ),
                      )
                    }
                  >
                    {Object.entries(issuedVatRegimes).map(([regime, label]) => (
                      <option key={regime} value={regime}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </HintedField>
            </div>
          )}
          {showVat && inv.kind === 'received' && (
            <InvoiceVatFields invoice={inv} onChange={onChange} />
          )}
          {suppliedAfterIssue(inv) && (
            <p className="full invoice-related-note" role="status">
              Datum plnění je pozdější než datum vystavení. U služby mimo EU platí dřívější z obou
              dat. Podle něj se určí období přiznání i kurz, proto datum zkontrolujte.
            </p>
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
