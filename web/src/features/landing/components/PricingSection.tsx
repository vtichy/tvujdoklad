import type { DockConfig } from '../../../shared/api/client';
import { SelfHostingDisclosure } from './SelfHostingDisclosure';

interface PricingSectionProps {
  config: DockConfig;
  configState: 'loading' | 'ready' | 'error';
  onRetryConfig: () => void;
}

const czk = (value: number) => value.toLocaleString('cs-CZ');

/** The free plan beside the cloud plan, whose price and order depend on this installation. */
export function PricingSection({ config, configState, onRetryConfig }: PricingSectionProps) {
  return (
    <section className="pricing">
      <h2 id="cena">Zdarma, nebo s cloudem</h2>
      <div className="plans">
        <article className="plan">
          <h3>V zařízení</h3>
          <p className="plan-description">Evidenci máte u sebe a zálohujete si ji sami.</p>
          <div className="plan-rates">
            <div>
              <strong>0 Kč</strong>
              <span>Bez registrace a bez poplatků.</span>
            </div>
          </div>
          <ul>
            <li>Faktury, dobropisy a úhrady bez omezení počtu</li>
            <li>Přijaté doklady, přiznání k DPH a kontrolní hlášení</li>
            <li>Průvodce daní z příjmů a podklady pro přehledy OSVČ</li>
            <li>Historie změn a připojení AI asistenta</li>
          </ul>
          <p className="plan-note">
            Pracujete v prohlížeči bez hesla. Zálohu si pravidelně stahujte na bezpečné místo, třeba
            do svého OneDrive, Google Drive nebo Dropboxu.
          </p>
          <a className="button large" href="/app">
            Začít bez registrace
          </a>
        </article>
        <article className="plan plan-cloud">
          <h3>Cloud</h3>
          <p className="plan-description">Stejné doklady v počítači i v telefonu.</p>
          {configState === 'ready' && !config.selfHosted && (
            <div className="plan-rates">
              <div>
                <strong>
                  {czk(config.syncPriceCzk)} Kč <small>bez DPH / měsíc</small>
                </strong>
                <span>{czk(config.monthlyTotalCzk)} Kč včetně DPH</span>
              </div>
              <div>
                <strong>
                  {czk(config.annualPriceCzk)} Kč <small>bez DPH / rok</small>
                </strong>
                <span>{czk(config.annualTotalCzk)} Kč včetně DPH</span>
              </div>
            </div>
          )}
          <ul>
            <li>Vše, co je zdarma</li>
            <li>Přístup k dokladům z počítače i telefonu</li>
            <li>Automatické ukládání evidence, příloh a historie</li>
            <li>1 GB šifrovaného úložiště</li>
            {config.aiAvailable && <li>AI import účtenek a přijatých faktur z PDF a fotografií</li>}
          </ul>
          {configState === 'loading' ? (
            <p className="plan-note" role="status">
              Zjišťuji, zda lze předplatné objednat…
            </p>
          ) : configState === 'error' ? (
            <div className="plan-unavailable">
              <p role="status">Nepodařilo se zjistit, zda lze předplatné objednat.</p>
              <button className="button" onClick={onRetryConfig}>
                Zkusit znovu
              </button>
            </div>
          ) : config.registrationOpen && (config.selfHosted || config.billingEnabled) ? (
            <a className="button primary large" href="/app?cloud&signup">
              {config.selfHosted ? 'Vytvořit účet' : 'Používat cloud'}
            </a>
          ) : !config.registrationOpen ? (
            <p className="plan-note">
              Registrace nových účtů je na této instalaci vypnutá. Máte-li účet, přihlaste se v
              aplikaci.
            </p>
          ) : (
            <p className="plan-note">Na této instalaci nelze předplatné objednat.</p>
          )}
        </article>
      </div>
      <SelfHostingDisclosure />
    </section>
  );
}
