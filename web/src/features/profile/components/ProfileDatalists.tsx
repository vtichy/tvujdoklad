import { banks } from '../model/profileCatalogs';

const countries = ['Česká republika', 'Slovensko', 'Německo', 'Polsko', 'Rakousko'];
const units = ['ks', 'hod', 'den', 'měsíc', 'kg', 'm', 'm²', 'm³', 'l', 'balení'];

/** Suggestions for the bank code, country and unit inputs. */
export function ProfileDatalists() {
  return (
    <>
      <datalist id="profile-bank-codes">
        {banks.map((bank) => (
          <option key={bank.code} value={bank.code}>
            {bank.name}
          </option>
        ))}
      </datalist>
      <datalist id="profile-countries">
        {countries.map((country) => (
          <option key={country} value={country} />
        ))}
      </datalist>
      <datalist id="profile-units">
        {units.map((unit) => (
          <option key={unit} value={unit} />
        ))}
      </datalist>
    </>
  );
}
