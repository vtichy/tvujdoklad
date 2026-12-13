import type { ReactNode } from 'react';

interface ProfileSectionProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}

/** One named group of the profile: the heading on the left, its fields beside it. */
export function ProfileSection({ title, description, children }: ProfileSectionProps) {
  return (
    <fieldset className="profile-section">
      <legend>{title}</legend>
      {description && <p className="profile-section-description">{description}</p>}
      <div className="profile-section-fields">{children}</div>
    </fieldset>
  );
}
