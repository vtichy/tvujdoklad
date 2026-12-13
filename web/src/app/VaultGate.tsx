import type { ReactNode } from 'react';
import { CloudSetup } from '../features/cloud';
import { Feedback } from '../shared/ui/FormFields';
import { EditorContext } from '../shared/vault/editor-recovery';
import { AccessActions } from './vault-gate/AccessActions';
import { AccessForm } from './vault-gate/AccessForm';
import { ArchiveDecision } from './vault-gate/ArchiveDecision';
import { LogoutDecision } from './vault-gate/LogoutDecision';
import { StartupScreen } from './vault-gate/StartupScreen';
import { useVaultGate } from './vault-gate/useVaultGate';

function GateBrand() {
  return (
    <a className="brand vault-brand" href="/" aria-label="Tvůj Doklad">
      <span className="brand-symbol" aria-hidden="true">
        td
      </span>
      <b>Tvůj Doklad</b>
    </a>
  );
}

export function VaultGate({ children }: { children: ReactNode }) {
  const gate = useVaultGate();
  if (gate.exists === null) return <StartupScreen cloudOpen={gate.cloudOpen} error={gate.error} />;

  const archiveDecision = gate.archiveDecisionOpen && (
    <ArchiveDecision onDecision={gate.handleArchiveDecision} />
  );
  const logoutDecision = gate.logoutDecisionOpen && (
    <LogoutDecision onDecision={gate.handleLogoutDecision} />
  );
  return (
    <>
      {gate.unlocked && !gate.cloudOpen && (
        <EditorContext.Provider value={gate.recoveredEditor}>
          <Feedback error={gate.error} />
          <div inert={gate.closing}>{children}</div>
          {archiveDecision}
          {logoutDecision}
        </EditorContext.Provider>
      )}
      {gate.cloudOpen && (
        <main className="vault-layout cloud-layout">
          <section className="dock-card vault-card">
            <GateBrand />
            <Feedback error={gate.error} />
            {logoutDecision}
            <CloudSetup
              initialMode={
                new URLSearchParams(location.search).has('signup') ? 'register' : 'login'
              }
              onComplete={gate.handleCloudComplete}
              onCancel={gate.handleCloudCancel}
            />
          </section>
        </main>
      )}
      {!gate.unlocked && !gate.cloudOpen && (
        <main className="vault-layout cloud-layout">
          <section className="dock-card vault-card">
            <GateBrand />
            <AccessForm
              mode={gate.mode}
              deviceLocal={gate.deviceLocal}
              recover={gate.recover}
              password={gate.password}
              fileName={gate.fileName}
              backupLoaded={gate.backupLoaded}
              busy={gate.busy}
              error={gate.error}
              onSubmit={gate.handleSubmit}
              onPasswordChange={gate.setPassword}
              onArchiveSelected={gate.handleArchiveSelected}
              onToggleRecover={gate.handleToggleRecover}
            />
            <AccessActions
              canReturn={Boolean(gate.exists)}
              restoring={gate.mode === 'restore'}
              busy={gate.busy}
              onBackToEvidence={gate.handleBackToEvidence}
              onShowRestore={gate.handleShowRestore}
              onOpenCloud={gate.handleOpenCloud}
            />
          </section>
          {archiveDecision}
          {logoutDecision}
        </main>
      )}
    </>
  );
}
