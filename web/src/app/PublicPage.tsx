import { LandingPage } from '../pages/LandingPage';
import { Legal } from '../pages/LegalPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import type { DockConfig } from '../shared/api/client';
import { guideAt } from '../features/guides';
import { GuidePage } from '../pages/GuidePage';
import { pageText } from './publicRoutes';

interface PublicPageProps {
  path: string;
  config: DockConfig;
  configState: 'loading' | 'ready' | 'error';
  onRetryConfig: () => void;
}

/** One page of the public web with its footer; the server renders the same component. */
export function PublicPage({ path, config, configState, onRetryConfig }: PublicPageProps) {
  const text = pageText(path);
  return (
    <>
      {path === '/' ? (
        <LandingPage config={config} configState={configState} retryConfig={onRetryConfig} />
      ) : !text ? (
        <NotFoundPage />
      ) : path === '/navody' || guideAt(path) ? (
        <GuidePage guide={guideAt(path)} title={text.title} />
      ) : (
        <Legal
          page={path.split('/')[1]}
          topicId={path.split('/')[2]}
          config={config}
          title={text.title}
        />
      )}
      <footer className="public-footer">
        <div className="public-footer-inner">
          <div>
            <a href="/" className="brand">
              <span className="brand-symbol" aria-hidden="true">
                td
              </span>
              <b>Tvůj Doklad</b>
            </a>
            <p>Fakturace, DPH a daň z příjmů pro OSVČ.</p>
            {config.operatorName && (
              <p>
                Provozovatel: {config.operatorName}, IČO {config.operatorIco},{' '}
                {config.operatorAddress} ·{' '}
                <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>
              </p>
            )}
          </div>
          <nav aria-label="Odkazy v patičce">
            <a href="/terms">Podmínky</a>
            <a href="/privacy">Soukromí a cookies</a>
            <a href="/navody">Návody</a>
            <a href="/docs">Nápověda</a>
            <a href="https://github.com/vtichy/tvujdoklad">GitHub</a>
          </nav>
        </div>
      </footer>
    </>
  );
}
