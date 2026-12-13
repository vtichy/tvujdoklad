import { useEffect, useRef, useState } from 'react';
import type { AppProfile } from '@tvujdoklad/core/types';
import { BankAccountFields } from './BankAccountFields';
import { DefaultsFieldset } from './DefaultsFieldset';
import { IdentityConfirmation } from './IdentityConfirmation';
import { InvoiceDesignPicker } from './InvoiceDesignPicker';
import { IssuerFieldset } from './IssuerFieldset';
import { ProfileDatalists } from './ProfileDatalists';
import { TaxOfficeFields } from './TaxOfficeFields';
import { VatFieldset } from './VatFieldset';

type Props = {
  value: AppProfile;
  onChange: (next: AppProfile) => void;
  onSave: () => void;
  saving: boolean;
  /** Whether the form differs from the saved profile; shown beside the save button. */
  unsaved?: boolean;
  focused?: boolean;
  onCancel?: () => void;
};

/**
 * The whole profile, or only the issuer and bank account when `focused` while completing an
 * invoice.
 */
export function ProfileSettings({
  value,
  onChange,
  onSave,
  saving,
  unsaved = false,
  focused = false,
  onCancel,
}: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focused) heading.current?.focus();
  }, [focused]);
  const handleIssuerChange = (patch: Partial<AppProfile['issuer']>) =>
    onChange({ ...value, issuer: { ...value.issuer, ...patch } });
  const handleDefaultsChange = (patch: Partial<AppProfile['defaults']>) =>
    onChange({ ...value, defaults: { ...value.defaults, ...patch } });
  const handleDphXmlChange = (patch: Partial<AppProfile['dphXml']>) =>
    onChange({ ...value, dphXml: { ...value.dphXml, ...patch } });
  // The confirmation stays for the whole edit that started from the test identity.
  const [confirming, setConfirming] = useState(false);
  if (value.identityStatus === 'test' && !confirming) setConfirming(true);
  const saveLabel = focused ? 'Uložit údaje a vrátit se k faktuře' : 'Uložit profil';

  return (
    <section className="profile-settings">
      <header className="profile-head">
        <h1 ref={heading} tabIndex={-1} className="page-title">
          {focused ? 'Moje fakturační údaje' : 'Profil'}
        </h1>
        <p className="page-lead">
          {focused
            ? 'Doplňte údaje vystavitele a bankovní účet pro fakturu.'
            : 'Vaše fakturační údaje a výchozí hodnoty pro nové doklady.'}
        </p>
      </header>

      {value.identityStatus === 'test' && (
        <aside className="notice warning">
          Profil zatím obsahuje smyšlené testovací údaje, které by se vytiskly na fakturu. Doplňte
          své jméno, adresu, IČO a bankovní účet a před uložením potvrďte, že jsou správně.
        </aside>
      )}

      <div className="card profile-sections">
        {!focused && <VatFieldset value={value} onChange={onChange} />}
        <IssuerFieldset value={value} onIssuerChange={handleIssuerChange} />
        {!focused && <TaxOfficeFields dphXml={value.dphXml} onChange={handleDphXmlChange} />}
        <BankAccountFields issuer={value.issuer} onChange={handleIssuerChange} />
        {!focused && (
          <>
            <DefaultsFieldset
              defaults={value.defaults}
              vatPayer={value.vatPeriod !== null}
              onChange={handleDefaultsChange}
            />
            <InvoiceDesignPicker
              value={value.defaults.invoiceDesign}
              onChange={(invoiceDesign) => handleDefaultsChange({ invoiceDesign })}
            />
          </>
        )}
      </div>

      <div className="profile-save">
        {confirming && <IdentityConfirmation value={value} onChange={onChange} />}
        <div className="profile-save-actions">
          {!focused && (
            <span className={`profile-save-state${unsaved ? ' unsaved' : ''}`} role="status">
              {unsaved ? 'Neuložené změny' : 'Vše uloženo'}
            </span>
          )}
          {focused && (
            <button type="button" className="btn" disabled={saving} onClick={onCancel}>
              Zpět k faktuře
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => void onSave()}
          >
            {saving ? 'Ukládám…' : saveLabel}
          </button>
        </div>
      </div>
      <ProfileDatalists />
    </section>
  );
}
