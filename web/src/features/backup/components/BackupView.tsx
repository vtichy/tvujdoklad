import { Feedback } from '../../../shared/ui/FormFields';
import { useBackup } from '../hooks/useBackup';
import { backupStepTitle } from '../model/backupSteps';
import { ArchivePasswordStep } from './ArchivePasswordStep';
import { BackupChoice } from './BackupChoice';
import { RecoveryKeyStep } from './RecoveryKeyStep';
import { UnsavedChangesStep } from './UnsavedChangesStep';

export function BackupView({
  onClose,
  onCloud,
  cloud = false,
  onBusyChange,
}: {
  onClose?: () => void;
  onCloud: () => void;
  cloud?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const backup = useBackup({ onClose, onCloud, cloud, onBusyChange });
  const { step, busy } = backup;
  return (
    <div className="backup-view">
      <h2>{backupStepTitle(step, cloud)}</h2>
      <Feedback error={backup.error} message={backup.notice} />
      {step === 'choice' && (
        <BackupChoice
          cloud={cloud}
          config={backup.config}
          busy={busy}
          onOpenCloud={backup.handleOpenCloud}
          onDownload={backup.handleDownload}
          onNewPassword={backup.handleNewPassword}
          onOpenArchive={backup.handleOpenArchive}
        />
      )}
      {step === 'changes' && (
        <UnsavedChangesStep
          busy={busy}
          onSaveAndDownload={backup.handleSaveAndDownload}
          onDownloadWithoutChanges={backup.handleDownloadWithoutChanges}
          onReturnToForm={backup.handleReturnToForm}
        />
      )}
      {step === 'password' && (
        <ArchivePasswordStep
          password={backup.password}
          confirmation={backup.confirmation}
          busy={busy}
          onPasswordChange={backup.setPassword}
          onConfirmationChange={backup.setConfirmation}
          onSubmit={backup.handlePasswordSubmit}
        />
      )}
      {step === 'recovery' && backup.recoveryKey !== null && (
        <RecoveryKeyStep
          recoveryKey={backup.recoveryKey}
          retained={backup.retained}
          busy={busy}
          onRetainedChange={backup.setRetained}
          onDownload={backup.handleDownloadWithNewPassword}
        />
      )}
      {(onClose || step !== 'choice') && (
        <button className="text-button backup-back" disabled={busy} onClick={backup.handleBack}>
          {onClose ? 'Zavřít' : 'Zpět k možnostem'}
        </button>
      )}
    </div>
  );
}
