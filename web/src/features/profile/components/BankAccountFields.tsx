import type { AppProfile } from '@tvujdoklad/core/types';
import { Hint } from '../../../shared/ui/Hint';
import { swiftForBankCode } from '../model/profileCatalogs';
import { ProfileField } from './ProfileField';
import { ProfileSection } from './ProfileSection';

interface BankAccountFieldsProps {
  issuer: AppProfile['issuer'];
  onChange: (patch: Partial<AppProfile['issuer']>) => void;
}

export function BankAccountFields({ issuer, onChange }: BankAccountFieldsProps) {
  return (
    <ProfileSection
      title="Bankovní účet"
      description="Tiskne se na faktury a do QR kódu pro platbu."
    >
      <ProfileField label="Číslo účtu">
        <input
          type="text"
          value={issuer.accountNumber}
          onChange={(e) => onChange({ accountNumber: e.target.value })}
        />
      </ProfileField>
      <ProfileField label="Kód banky">
        <input
          list="profile-bank-codes"
          inputMode="numeric"
          maxLength={4}
          value={issuer.bankCode}
          onChange={(event) => {
            const bankCode = event.target.value;
            onChange({ bankCode, swift: swiftForBankCode(bankCode) });
          }}
        />
      </ProfileField>
      <ProfileField
        label="IBAN"
        hint={
          <Hint label="Kdy vyplnit IBAN a SWIFT">
            IBAN a SWIFT potřebují odběratelé, kteří platí ze zahraničí. SWIFT české banky se doplní
            podle kódu banky.
          </Hint>
        }
      >
        <input
          type="text"
          value={issuer.iban}
          onChange={(e) => onChange({ iban: e.target.value })}
        />
      </ProfileField>
      <ProfileField label="SWIFT">
        <input
          type="text"
          value={issuer.swift}
          onChange={(e) => onChange({ swift: e.target.value })}
        />
      </ProfileField>
    </ProfileSection>
  );
}
