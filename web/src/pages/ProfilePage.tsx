import type { AppProfile } from '@tvujdoklad/core/types';
import { ProfileSettings } from '../features/profile';

interface ProfilePageProps {
  profile: AppProfile;
  onChange: (profile: AppProfile) => void;
  saving: boolean;
  unsaved: boolean;
  onSave: () => void;
  /** Present while the issuer details are completed for a PDF; the form then returns to it. */
  onCancel?: () => void;
}

export function ProfilePage({
  profile,
  onChange,
  saving,
  unsaved,
  onSave,
  onCancel,
}: ProfilePageProps) {
  return (
    <ProfileSettings
      value={profile}
      onChange={onChange}
      saving={saving}
      unsaved={unsaved}
      focused={Boolean(onCancel)}
      onCancel={onCancel}
      onSave={onSave}
    />
  );
}
