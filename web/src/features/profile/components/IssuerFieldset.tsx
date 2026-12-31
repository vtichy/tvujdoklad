import type { AppProfile } from '@tvujdoklad/core/types';
import { formatCzechZip } from '../../../shared/lib/address';
import { CountrySelect } from '../../../shared/ui/CountrySelect';
import { Hint } from '../../../shared/ui/Hint';
import { PublishedAccountChoice } from '../../../shared/ui/PublishedAccountChoice';
import { useIssuerAres } from '../hooks/useIssuerAres';
import { swiftForBankCode } from '../model/profileCatalogs';
import { ProfileField } from './ProfileField';
import { ProfileSection } from './ProfileSection';

interface IssuerFieldsetProps {
  value: AppProfile;
  onIssuerChange: (patch: Partial<AppProfile['issuer']>) => void;
}

/** The issuer printed on invoices. */
export function IssuerFieldset({ value, onIssuerChange }: IssuerFieldsetProps) {
  const { issuer } = value;
  const vatPayer = value.vatPeriod !== null;
  const ares = useIssuerAres(issuer.ico, vatPayer, onIssuerChange);
  const text = (field: keyof AppProfile['issuer']) => ({
    type: 'text',
    value: issuer[field] ?? '',
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      onIssuerChange({ [field]: event.target.value }),
  });

  return (
    <ProfileSection title="Údaje podnikatele" description="Tisknou se na vydané faktury.">
      <div className="profile-ico">
        <ProfileField label="IČO">
          <input {...text('ico')} inputMode="numeric" />
        </ProfileField>
        <button
          type="button"
          className="btn"
          disabled={ares.loading || !issuer.ico.trim()}
          onClick={() => void ares.lookup()}
        >
          {ares.loading ? 'Načítám…' : 'Doplnit z ARES'}
        </button>
        {ares.status && (
          <p
            className={ares.status.succeeded ? 'profile-ares-status' : 'field-error'}
            role={ares.status.succeeded ? 'status' : 'alert'}
          >
            {ares.status.text}
          </p>
        )}
        {ares.publishedAccounts.length > 0 && (
          <PublishedAccountChoice
            accounts={ares.publishedAccounts}
            current={issuer}
            onSelect={({ accountNumber, bankCode }) =>
              onIssuerChange({ accountNumber, bankCode, swift: swiftForBankCode(bankCode) })
            }
          />
        )}
      </div>
      <ProfileField label="Křestní jméno">
        <input {...text('firstName')} />
      </ProfileField>
      <ProfileField label="Příjmení">
        <input {...text('lastName')} />
      </ProfileField>
      <ProfileField label="Ulice (bez čísla)">
        <input {...text('street')} />
      </ProfileField>
      <div className="profile-pair">
        <ProfileField label="Číslo popisné">
          <input {...text('houseNumber')} />
        </ProfileField>
        <ProfileField label="Číslo orientační">
          <input {...text('orientationNumber')} />
        </ProfileField>
      </div>
      <ProfileField label="PSČ">
        <input
          {...text('zip')}
          inputMode="numeric"
          onBlur={(event) => onIssuerChange({ zip: formatCzechZip(event.target.value) })}
        />
      </ProfileField>
      <ProfileField label="Město">
        <input {...text('city')} />
      </ProfileField>
      <ProfileField label="Stát">
        <CountrySelect value={issuer.country} onChange={(country) => onIssuerChange({ country })} />
      </ProfileField>
      {vatPayer && (
        <ProfileField label="DIČ">
          <input {...text('dic')} />
        </ProfileField>
      )}
      <ProfileField
        label="Údaj o zápisu v rejstříku"
        wide
        hint={
          <Hint label="Co je údaj o zápisu">
            Tiskne se na vydané faktury pod IČO a DIČ. Uveďte rejstřík nebo jinou evidenci, kde jste
            jako podnikatel zapsáni. Prázdné pole se netiskne. Na anglické faktuře se výchozí text
            vytiskne anglicky, vlastní text tak, jak je napsán.
          </Hint>
        }
      >
        <input
          {...text('registerEntry')}
          maxLength={200}
          placeholder="Fyzická osoba zapsaná v živnostenském rejstříku."
        />
      </ProfileField>
      <ProfileField label="E-mail">
        <input {...text('email')} type="email" />
      </ProfileField>
      <ProfileField label="Telefon">
        <input {...text('phone')} />
      </ProfileField>
    </ProfileSection>
  );
}
