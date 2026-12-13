import type { AppProfile } from '@tvujdoklad/core/types';
import { Hint } from '../../../shared/ui/Hint';
import { ProfileField } from './ProfileField';
import { ProfileSection } from './ProfileSection';

interface VatFieldsetProps {
  value: AppProfile;
  onChange: (next: AppProfile) => void;
}

export function VatFieldset({ value, onChange }: VatFieldsetProps) {
  return (
    <ProfileSection title="DPH">
      <ProfileField
        label="Režim DPH"
        hint={
          <Hint label="Co režim DPH mění">
            Jako neplátce vystavujete faktury a zapisujete úhrady. Přijaté doklady a část DPH a KH
            se skryjí, dříve uložené doklady v evidenci zůstanou. Zda podáváte přiznání měsíčně,
            nebo čtvrtletně, najdete v rozhodnutí o registraci k DPH.
          </Hint>
        }
      >
        <select
          value={value.vatPeriod ?? 'nonpayer'}
          onChange={(event) =>
            onChange({
              ...value,
              vatPeriod:
                event.target.value === 'nonpayer'
                  ? null
                  : (event.target.value as AppProfile['vatPeriod']),
            })
          }
        >
          <option value="nonpayer">Neplátce DPH</option>
          <option value="month">Měsíční plátce</option>
          <option value="quarter">Čtvrtletní plátce</option>
        </select>
      </ProfileField>
    </ProfileSection>
  );
}
