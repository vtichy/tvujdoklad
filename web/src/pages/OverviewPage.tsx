import type { AppProfile, LedgerData } from '@tvujdoklad/core/types';
import { GettingStarted, setupStep } from '../features/onboarding';
import { OverviewPanel } from '../features/overview';

interface OverviewPageProps {
  data: LedgerData;
  profile: AppProfile;
  vatPayer: boolean;
  profileSaving: boolean;
  swiftForBankCode: (bankCode: string) => string;
  onSaveProfile: (profile: AppProfile) => Promise<boolean>;
  onCreateInvoice: () => void;
}

/** The first-run block while setup is unfinished, above the figures once documents exist. */
export function OverviewPage({
  data,
  profile,
  vatPayer,
  profileSaving,
  swiftForBankCode,
  onSaveProfile,
  onCreateInvoice,
}: OverviewPageProps) {
  const step = setupStep(profile, data.invoices);
  return (
    <>
      {step !== 'done' && (
        <GettingStarted
          step={step}
          profile={profile}
          saving={profileSaving}
          swiftForBankCode={swiftForBankCode}
          onSaveProfile={onSaveProfile}
          onCreateInvoice={onCreateInvoice}
        />
      )}
      {data.invoices.length > 0 && <OverviewPanel data={data} vatPayer={vatPayer} />}
    </>
  );
}
