import type { AppProfile } from '@tvujdoklad/core/types';
import { isUnlistedCode, taxBranchesOf, taxOffices } from '../model/profileCatalogs';
import { ProfileField } from './ProfileField';
import { ProfileSection } from './ProfileSection';

interface TaxOfficeFieldsProps {
  dphXml: AppProfile['dphXml'];
  onChange: (patch: Partial<AppProfile['dphXml']>) => void;
}

export function TaxOfficeFields({ dphXml, onChange }: TaxOfficeFieldsProps) {
  const branches = taxBranchesOf(dphXml.taxOfficeCode);
  return (
    <ProfileSection title="Finanční úřad" description="Uvádí se v souborech pro daňová podání.">
      <ProfileField label="Finanční úřad">
        <select
          value={dphXml.taxOfficeCode}
          onChange={(event) =>
            onChange({ taxOfficeCode: event.target.value, taxOfficeOfficeCode: '' })
          }
        >
          <option value="">Vyberte finanční úřad</option>
          {isUnlistedCode(dphXml.taxOfficeCode, taxOffices) && (
            <option value={dphXml.taxOfficeCode}>{dphXml.taxOfficeCode} · uložený kód</option>
          )}
          {taxOffices.map((office) => (
            <option key={office.code} value={office.code}>
              {office.code} · {office.name}
            </option>
          ))}
        </select>
      </ProfileField>
      <ProfileField label="Územní pracoviště">
        <select
          value={dphXml.taxOfficeOfficeCode}
          onChange={(event) => onChange({ taxOfficeOfficeCode: event.target.value })}
        >
          <option value="">Vyberte územní pracoviště</option>
          {isUnlistedCode(dphXml.taxOfficeOfficeCode, branches) && (
            <option value={dphXml.taxOfficeOfficeCode}>
              {dphXml.taxOfficeOfficeCode} · uložený kód, ověřte příslušnost
            </option>
          )}
          {branches.map((branch) => (
            <option key={branch.code} value={branch.code}>
              {branch.code} · {branch.name}
            </option>
          ))}
        </select>
      </ProfileField>
    </ProfileSection>
  );
}
