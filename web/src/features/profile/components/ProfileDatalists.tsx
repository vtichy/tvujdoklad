import { banks } from '../model/profileCatalogs';

const units = ['ks', 'hod', 'den', 'měsíc', 'kg', 'm', 'm²', 'm³', 'l', 'balení'];

/** Suggestions for the bank code and unit inputs. */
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
      <datalist id="profile-units">
        {units.map((unit) => (
          <option key={unit} value={unit} />
        ))}
      </datalist>
    </>
  );
}
