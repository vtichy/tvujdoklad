import { VaultGate } from './VaultGate';
import { useEffect, useState } from 'react';
import { Workspace } from './Workspace';
import { dockApi, type DockConfig } from '../shared/api/client';
import { PublicPage } from './PublicPage';
import { analyticsChoice, setAnalyticsChoice, trackPublicPage } from '../shared/lib/analytics';
import { keepCzechTypography } from '../shared/lib/czechTypography';

const unknownConfig: DockConfig = {
  name: 'Tvůj Doklad',
  registrationOpen: false,
  selfHosted: true,
  operatorName: '',
  operatorIco: '',
  operatorAddress: '',
  contactEmail: '',
  legalVersion: '2026-12-12',
  syncPriceCzk: 59,
  monthlyTotalCzk: 71.39,
  annualPriceCzk: 499,
  annualTotalCzk: 603.79,
  sourceUrl: '/source.tar.gz',
  billingEnabled: false,
  aiAvailable: false,
  aiMonthlyLimit: 300,
};

interface EntryProps {
  path: string;
  /** The configuration a page rendered on the server was built with; null asks the server. */
  knownConfig: DockConfig | null;
}

export default function Entry({ path, knownConfig }: EntryProps) {
  const [config, setConfig] = useState(knownConfig ?? unknownConfig);
  const [configState, setConfigState] = useState<'loading' | 'ready' | 'error'>(
    knownConfig ? 'ready' : 'loading',
  );
  const [configAttempt, setConfigAttempt] = useState(0);
  const [privacy, setPrivacy] = useState(false);
  useEffect(() => {
    if (knownConfig) return;
    dockApi<DockConfig>('auth/config')
      .then((value) => {
        setConfig(value);
        setConfigState('ready');
      })
      .catch(() => setConfigState('error'));
  }, [knownConfig, configAttempt]);
  useEffect(() => {
    setPrivacy(
      path !== '/app' &&
        Boolean(import.meta.env.VITE_UMAMI_WEBSITE_ID) &&
        analyticsChoice() === null,
    );
    trackPublicPage(path);
    const open = () => setPrivacy(true);
    window.addEventListener('dock:privacy', open);
    return () => window.removeEventListener('dock:privacy', open);
  }, [path]);
  useEffect(() => keepCzechTypography(document.body), []);
  const choose = (allowed: boolean) => {
    setAnalyticsChoice(allowed);
    setPrivacy(false);
    if (allowed) trackPublicPage(path);
  };
  return (
    <>
      {path === '/app' ? (
        <VaultGate>
          <Workspace />
        </VaultGate>
      ) : (
        <PublicPage
          path={path}
          config={config}
          configState={configState}
          onRetryConfig={() => {
            setConfigState('loading');
            setConfigAttempt((attempt) => attempt + 1);
          }}
        />
      )}
      {privacy && (
        <section className="consent" aria-label="Volitelná analytika">
          <div>
            <b>Povolit měření návštěvnosti?</b>
            <p>
              Měření ukazuje, které stránky webu lidé čtou. Práce v aplikaci ani obsah dokladů se
              neměří. <a href="/privacy#cookies">Soukromí a cookies</a>
            </p>
          </div>
          <div className="consent-actions">
            <button className="button" onClick={() => choose(false)}>
              Odmítnout
            </button>
            <button className="button" onClick={() => choose(true)}>
              Povolit měření
            </button>
          </div>
        </section>
      )}
    </>
  );
}
