import { useState } from 'react';
import type { AppProfile } from '@tvujdoklad/core/types';
import { ProfileField } from './ProfileField';
import { ProfileSection } from './ProfileSection';

interface DefaultsFieldsetProps {
  defaults: AppProfile['defaults'];
  vatPayer: boolean;
  onChange: (patch: Partial<AppProfile['defaults']>) => void;
}

export function DefaultsFieldset({ defaults, vatPayer, onChange }: DefaultsFieldsetProps) {
  const [dueDaysInput, setDueDaysInput] = useState<string | null>(null);
  return (
    <ProfileSection title="Výchozí hodnoty" description="Předvyplní se v nových dokladech.">
      <ProfileField label="Země u nového kontaktu">
        <input
          type="text"
          list="profile-countries"
          value={defaults.contactCountry}
          onChange={(e) => onChange({ contactCountry: e.target.value })}
        />
      </ProfileField>
      <ProfileField label="Splatnost (dny)">
        <input
          type="number"
          min={0}
          max={365}
          value={dueDaysInput ?? String(defaults.dueDays)}
          onChange={(e) => {
            const raw = e.target.value;
            setDueDaysInput(raw);
            if (/^\d+$/.test(raw.trim())) onChange({ dueDays: Number.parseInt(raw.trim(), 10) });
          }}
          onBlur={() => setDueDaysInput(null)}
        />
      </ProfileField>
      {vatPayer && (
        <ProfileField label="Výchozí sazba DPH %">
          <select
            value={defaults.defaultVatRatePercent}
            onChange={(e) => onChange({ defaultVatRatePercent: Number(e.target.value) })}
          >
            <option value={0}>0 %</option>
            <option value={12}>12 %</option>
            <option value={21}>21 %</option>
          </select>
        </ProfileField>
      )}
      <ProfileField label="Výchozí měrná jednotka">
        <input
          type="text"
          list="profile-units"
          value={defaults.lineUnit}
          onChange={(e) => onChange({ lineUnit: e.target.value })}
        />
      </ProfileField>
      <ProfileField label="Výchozí popis položky">
        <input
          type="text"
          value={defaults.lineDescription}
          onChange={(e) => onChange({ lineDescription: e.target.value })}
        />
      </ProfileField>
      <ProfileField label="Text nad položkami vydané faktury" wide>
        <input
          type="text"
          value={defaults.invoiceTextBeforeLines}
          onChange={(e) => onChange({ invoiceTextBeforeLines: e.target.value })}
        />
      </ProfileField>
      <ProfileField label="Formát čísel">
        <select
          value={defaults.uiLocale}
          onChange={(event) => onChange({ uiLocale: event.target.value })}
        >
          <option value="cs-CZ">Čeština (1 234,56)</option>
          <option value="en-GB">Angličtina (1,234.56)</option>
          <option value="de-DE">Němčina (1.234,56)</option>
          <option value="pl-PL">Polština (1 234,56)</option>
        </select>
      </ProfileField>
    </ProfileSection>
  );
}
