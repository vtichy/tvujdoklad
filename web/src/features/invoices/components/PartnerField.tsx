import { useState } from 'react';
import type { AppLedgerDefaults, Contact, LedgerInvoice } from '@tvujdoklad/core/types';
import { normalizeIco, type AresCompany } from '../../../shared/api/ares';
import { aresContactPatch, emptyContact } from '../../../shared/ledger/drafts';
import { formatCzechZip } from '../../../shared/lib/address';
import { CountrySelect } from '../../../shared/ui/CountrySelect';
import { newPartnerOf, newPartnerPatch, partnerRole, withoutPartner } from '../model/invoiceEditor';
import { contactWithIco, partnerAddress } from '../model/partnerSearch';
import { PartnerSearch } from './PartnerSearch';

interface PartnerFieldProps {
  invoice: LedgerInvoice;
  contacts: Contact[];
  invoices: LedgerInvoice[];
  defaults: AppLedgerDefaults;
  showVat: boolean;
  onChange: (patch: Partial<LedgerInvoice>) => void;
  onLinkContact: (contact: Contact) => void;
}

/**
 * The customer or supplier of a document: a saved contact, a new partner to check before the
 * document is saved, or the search that finds one in the contacts or in ARES.
 */
export function PartnerField({
  invoice,
  contacts,
  invoices,
  defaults,
  showVat,
  onChange,
  onLinkContact,
}: PartnerFieldProps) {
  const role = partnerRole(invoice.kind);
  const linked = contacts.find((contact) => contact.id === invoice.partnerId);
  const newPartner = newPartnerOf(invoice);
  const [changing, setChanging] = useState(false);
  /** Whether the new partner came from ARES, so the form asks only to check it. */
  const [fromAres, setFromAres] = useState(false);

  const link = (contact: Contact) => {
    setChanging(false);
    onLinkContact(contact);
  };

  const fillFromAres = (company: AresCompany) => {
    const saved = contactWithIco(contacts, company.ico);
    if (saved) {
      link(saved);
      return;
    }
    const blank = emptyContact(defaults);
    setChanging(false);
    setFromAres(true);
    onChange(newPartnerPatch({ ...blank, ...aresContactPatch(blank, company) }));
  };

  const fillByHand = (query: string) => {
    // A typed number is more likely an IČO than a name.
    const ico = normalizeIco(query);
    const typed = /^\d+$/.test(ico) ? { ico } : { companyName: query.trim() };
    setChanging(false);
    setFromAres(false);
    onChange(newPartnerPatch({ ...emptyContact(defaults), ...typed }));
  };

  const startOver = () => {
    setChanging(true);
    onChange(withoutPartner);
  };

  if (newPartner)
    return (
      <NewPartnerFields
        partner={newPartner}
        kind={invoice.kind}
        role={role}
        fromAres={fromAres}
        showVat={showVat}
        savedWithIco={contactWithIco(contacts, newPartner.ico)}
        onChange={(patch) => onChange(newPartnerPatch({ ...newPartner, ...patch }))}
        onLinkContact={link}
        onStartOver={startOver}
      />
    );

  if (linked && !changing)
    return (
      <div className="full partner-chosen">
        <span className="partner-chosen-label">{role.title}</span>
        <div className="partner-chosen-card">
          <div>
            <b>{linked.companyName || 'Bez názvu'}</b>
            <span>{partnerDetails(linked, showVat)}</span>
          </div>
          <button type="button" className="btn" onClick={() => setChanging(true)}>
            Změnit {role.object}
          </button>
        </div>
      </div>
    );

  return (
    <div className="full">
      <PartnerSearch
        label={role.title}
        contacts={contacts}
        invoices={invoices}
        kind={invoice.kind}
        autoFocus={changing}
        onContact={link}
        onAres={fillFromAres}
        onManual={fillByHand}
      />
      {linked && (
        <button type="button" className="text-button" onClick={() => setChanging(false)}>
          Ponechat původního {role.object}
        </button>
      )}
    </div>
  );
}

interface NewPartnerFieldsProps {
  partner: Contact;
  kind: LedgerInvoice['kind'];
  role: ReturnType<typeof partnerRole>;
  fromAres: boolean;
  showVat: boolean;
  /** A saved contact with the same IČO, which the document should rather use. */
  savedWithIco: Contact | undefined;
  onChange: (patch: Partial<Contact>) => void;
  onLinkContact: (contact: Contact) => void;
  onStartOver: () => void;
}

/** The new partner's details to check or complete; they become a contact with the document. */
function NewPartnerFields({
  partner,
  kind,
  role,
  fromAres,
  showVat,
  savedWithIco,
  onChange,
  onLinkContact,
  onStartOver,
}: NewPartnerFieldsProps) {
  return (
    <fieldset className="full partner-new">
      <legend>Nový {role.title.toLowerCase()}</legend>
      <p className="partner-new-note" role="status">
        {fromAres && 'Údaje jsou doplněné z ARES. Zkontrolujte je.'}
        {!fromAres &&
          (kind === 'issued'
            ? 'Vyplňte údaje, které se vytisknou na fakturu.'
            : 'Vyplňte údaje dodavatele podle dokladu.')}{' '}
        Po uložení dokladu najdete {role.object} v Kontaktech.
      </p>
      {savedWithIco && (
        <p className="partner-new-note">
          Kontakt s tímto IČO už máte: {savedWithIco.companyName}.{' '}
          <button type="button" className="text-button" onClick={() => onLinkContact(savedWithIco)}>
            Použít uložený kontakt
          </button>
        </p>
      )}
      <div className="form-grid form-grid--compact">
        <label className="full">
          Název nebo jméno
          <input
            autoFocus={!fromAres && !partner.companyName}
            maxLength={200}
            value={partner.companyName}
            onChange={(event) => onChange({ companyName: event.target.value })}
          />
        </label>
        <label>
          IČO
          <input
            inputMode="numeric"
            value={partner.ico}
            onChange={(event) => onChange({ ico: normalizeIco(event.target.value) })}
          />
        </label>
        {showVat && (
          <label>
            DIČ
            <input
              value={partner.dic}
              onChange={(event) => onChange({ dic: event.target.value })}
            />
          </label>
        )}
        <label className="full">
          Ulice a číslo
          <input
            value={partner.street}
            onChange={(event) => onChange({ street: event.target.value })}
          />
        </label>
        <label>
          PSČ
          <input
            inputMode="numeric"
            value={partner.zip}
            onChange={(event) => onChange({ zip: event.target.value })}
            onBlur={(event) => onChange({ zip: formatCzechZip(event.target.value) })}
          />
        </label>
        <label>
          Město
          <input
            value={partner.city}
            onChange={(event) => onChange({ city: event.target.value })}
          />
        </label>
        <CountrySelect
          label="Země"
          value={partner.country}
          onChange={(country) => onChange({ country })}
        />
      </div>
      <button type="button" className="text-button" onClick={onStartOver}>
        Vybrat jiného {role.object}
      </button>
    </fieldset>
  );
}

const partnerDetails = (contact: Contact, showVat: boolean) =>
  [
    partnerAddress(contact),
    contact.ico && `IČO ${contact.ico}`,
    showVat && contact.dic && `DIČ ${contact.dic}`,
  ]
    .filter(Boolean)
    .join(' · ');
