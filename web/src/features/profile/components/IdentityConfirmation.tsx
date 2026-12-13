import type { AppProfile } from '@tvujdoklad/core/types';
import { CheckField } from '../../../shared/ui/FormFields';

interface IdentityConfirmationProps {
  value: AppProfile;
  onChange: (next: AppProfile) => void;
}

/** Confirms that a test or personal profile now holds the owner's own details. */
export function IdentityConfirmation({ value, onChange }: IdentityConfirmationProps) {
  if (value.identityStatus !== 'test' && value.identityStatus !== 'personal') return null;
  return (
    <CheckField
      checked={value.identityStatus === 'personal'}
      onChange={(checked) => onChange({ ...value, identityStatus: checked ? 'personal' : 'test' })}
    >
      Údaje vystavitele a bankovní účet jsou moje vlastní a mám je zkontrolované.
    </CheckField>
  );
}
