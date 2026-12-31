import type { AppProfile } from '@tvujdoklad/core/types';
import { CountrySelect } from '../../../shared/ui/CountrySelect';
import { Hint } from '../../../shared/ui/Hint';
import { NumberInput } from '../../../shared/ui/NumberInput';
import { ProfileField } from './ProfileField';
import { ProfileSection } from './ProfileSection';

interface DefaultsFieldsetProps {
  defaults: AppProfile['defaults'];
  vatPayer: boolean;
  onChange: (patch: Partial<AppProfile['defaults']>) => void;
}

export function DefaultsFieldset({ defaults, vatPayer, onChange }: DefaultsFieldsetProps) {
  return (
    <ProfileSection title="Výchozí hodnoty" description="Předvyplní se v nových dokladech.">
      <ProfileField label="Země u nového kontaktu">
        <CountrySelect
          value={defaults.contactCountry}
          onChange={(contactCountry) => onChange({ contactCountry })}
        />
      </ProfileField>
      <ProfileField label="Splatnost (dny)">
        <NumberInput
          integer
          value={defaults.dueDays}
          onChange={(dueDays) => onChange({ dueDays: dueDays ?? Number.NaN })}
        />
      </ProfileField>
      {vatPayer && (
        <>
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
          <ProfileField
            label="Odpočet DPH u dokladů k vozidlu (%)"
            hint={
              <Hint label="Jak se použije odpočet u dokladů k vozidlu">
                Kolik procent jízd je pro podnikání. AI import toto procento nastaví jako poměrný
                odpočet u přijatých dokladů za palivo, servis, díly nebo parkování. U auta jen pro
                podnikání nechte 100. Dříve uložené doklady se nezmění.
              </Hint>
            }
          >
            <NumberInput
              value={Number((defaults.vehicleVatDeductionRatio * 100).toFixed(8))}
              onChange={(percent) =>
                onChange({ vehicleVatDeductionRatio: (percent ?? Number.NaN) / 100 })
              }
            />
          </ProfileField>
        </>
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
