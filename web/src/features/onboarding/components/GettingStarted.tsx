import type { AppProfile } from '@tvujdoklad/core/types';
import { Icon } from '../../../shared/ui/Icon';
import { keepDeviceEvidence } from '../../../shared/vault/device-evidence';
import { useIssuerSetup } from '../hooks/useIssuerSetup';
import { profileWithIssuer, setupChecklist, type SetupStep } from '../model/setup';
import { IssuerSetupForm } from './IssuerSetupForm';

interface GettingStartedProps {
  step: Exclude<SetupStep, 'done'>;
  profile: AppProfile;
  saving: boolean;
  /** The SWIFT printed for a Czech bank code, empty when unknown. */
  swiftForBankCode: (bankCode: string) => string;
  onSaveProfile: (profile: AppProfile) => Promise<boolean>;
  onCreateInvoice: () => void;
}

/** The first-run block on the overview: own details, then the first invoice. */
export function GettingStarted({
  step,
  profile,
  saving,
  swiftForBankCode,
  onSaveProfile,
  onCreateInvoice,
}: GettingStartedProps) {
  const setup = useIssuerSetup();

  const handleSubmit = () => {
    if (!setup.validate()) return;
    const { draft } = setup;
    const own = profileWithIssuer(profile, draft, swiftForBankCode(draft.bankCode.trim()));
    // From here the evidence holds the owner's real data.
    void onSaveProfile(own).then((saved) => {
      if (saved) void keepDeviceEvidence();
    });
  };

  return (
    <section className="card setup" aria-labelledby="setup-title">
      <div className="setup-intro">
        <h2 id="setup-title">První kroky</h2>
        <ol className="setup-checklist">
          {setupChecklist(step).map((item, index) => (
            <li key={item.label} className={item.done ? 'done' : undefined}>
              <span className="setup-check" aria-hidden="true">
                {item.done ? <Icon name="check" size={14} /> : index + 1}
              </span>
              <span>{item.label}</span>
              <span className="visually-hidden">{item.done ? '(hotovo)' : '(zbývá)'}</span>
            </li>
          ))}
        </ol>
      </div>

      {step === 'details' ? (
        <div className="setup-step">
          <h3>Vaše fakturační údaje</h3>
          <p>
            Stačí jméno, IČO si pamatovat nemusíte. Údaje se doplní z veřejného rejstříku ARES a
            tisknou se na faktury.
          </p>
          <IssuerSetupForm
            setup={setup}
            saving={saving}
            onSubmit={handleSubmit}
            onTryInvoice={onCreateInvoice}
          />
        </div>
      ) : (
        <div className="setup-step">
          <h3>První faktura</h3>
          <p>
            Vyplníte odběratele a položky a stáhnete PDF s QR kódem pro platbu. Odběratele najdete v
            ARES podle názvu nebo IČO.
          </p>
          <div className="setup-actions">
            <button type="button" className="btn btn-primary" onClick={onCreateInvoice}>
              Vystavit první fakturu
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
