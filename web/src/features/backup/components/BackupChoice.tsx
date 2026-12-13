import type { DockConfig } from '../../../shared/api/client';
import { CloudPrice } from '../../../shared/ui/CloudPrice';
import { Icon } from '../../../shared/ui/Icon';

interface BackupChoiceProps {
  cloud: boolean;
  config: DockConfig | null;
  busy: boolean;
  onOpenCloud: () => void;
  onDownload: () => void;
  onNewPassword: () => void;
  onOpenArchive: () => void;
}

/** The cloud offer beside the free archive download, and loading a backup instead. */
export function BackupChoice({
  cloud,
  config,
  busy,
  onOpenCloud,
  onDownload,
  onNewPassword,
  onOpenArchive,
}: BackupChoiceProps) {
  if (cloud)
    return (
      <div className="backup-step">
        <p>
          Evidence se ukládá do vašeho účtu. Záloha je šifrovaný archiv .vault s doklady, přílohami
          a historií, který si uchováte u sebe. Otevřete ho heslem k účtu, které platí při stažení.
        </p>
        <button className="button primary large" disabled={busy} onClick={onDownload}>
          <Icon name="download" size={16} />
          Stáhnout zálohu
        </button>
      </div>
    );
  return (
    <div className="backup-step">
      <p className="backup-lead">
        Evidence je uložená jen v tomto prohlížeči. Stahujte si její zálohy, nebo ji ukládejte do
        cloudu.
      </p>
      <div className="backup-offers">
        <section className="backup-cloud-offer">
          <h3>Cloud pro více zařízení</h3>
          <ul>
            <li>Stejné doklady otevřete na počítači i v telefonu.</li>
            <li>Evidence se ukládá do vašeho účtu sama.</li>
            {config?.aiAvailable && (
              <li>AI import načte údaje z PDF a fotografií účtenek a přijatých faktur.</li>
            )}
          </ul>
          {!config?.selfHosted && (
            <p className="backup-offer-price">
              <CloudPrice config={config} />
            </p>
          )}
          <button className="button primary large" disabled={busy} onClick={onOpenCloud}>
            Používat cloud
          </button>
        </section>
        <section className="backup-archive-offer">
          <h3>Záloha do souboru zdarma</h3>
          <p>
            Stáhnete šifrovaný archiv .vault s doklady, přílohami a historií. Uložte ho mimo toto
            zařízení. Sám se neaktualizuje, proto ho po dalších změnách stáhněte znovu. Když v
            prohlížeči smažete data webu, zůstane vám jen to, co je v poslední záloze. Některé
            prohlížeče data webu smažou i samy, když ho delší dobu neotevřete.
          </p>
          <button className="button secondary large" disabled={busy} onClick={onDownload}>
            <Icon name="download" size={16} />
            Stáhnout zálohu
          </button>
          <button className="text-button" disabled={busy} onClick={onNewPassword}>
            Nastavit nové heslo k archivu
          </button>
        </section>
      </div>
      <div className="backup-restore">
        <div>
          <h3>Máte zálohu z dřívějška?</h3>
          <p>Evidenci ze souboru načtete do tohoto prohlížeče. Nahrazení nejdřív potvrdíte.</p>
        </div>
        <button className="button secondary" disabled={busy} onClick={onOpenArchive}>
          <Icon name="upload" size={16} />
          Načíst zálohu
        </button>
      </div>
    </div>
  );
}
