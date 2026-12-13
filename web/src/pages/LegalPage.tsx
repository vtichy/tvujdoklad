import { useEffect } from 'react';
import { configuredHelpTopics, Help, HelpTopicPage } from '../features/help';
import { LandingNav } from '../features/landing';
import { IndependentInstallation, legalSections, Privacy, Terms } from '../features/legal';
import type { DockConfig } from '../shared/api/client';
import { useAddressedSection } from '../shared/lib/useAddressedSection';

const pages = [
  ['docs', 'Nápověda'],
  ['terms', 'Podmínky služby'],
  ['privacy', 'Soukromí a cookies'],
] as const;

function Operator({ page, config }: { page: string; config: DockConfig }) {
  if (config.selfHosted && !config.operatorName && !config.contactEmail) return null;
  return (
    <section className="operator" id="kontakt">
      <h2>{page === 'docs' ? 'Potřebujete pomoc?' : 'Provozovatel a kontakt'}</h2>
      {config.operatorName || config.contactEmail ? (
        <>
          {page === 'docs' && (
            <p>
              Napište, co jste dělali a co se stalo jinak, než jste čekali. Snímky obrazovky
              posílejte jen s ukázkovými daty. Hesla ani obnovovací klíče neposílejte nikdy.
            </p>
          )}
          <p>
            {[
              config.operatorName,
              config.operatorIco && `IČO ${config.operatorIco}`,
              config.operatorDic && `DIČ ${config.operatorDic}`,
              config.operatorAddress,
            ]
              .filter(Boolean)
              .join(' · ')}
            {config.contactEmail && (
              <>
                <br />
                <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>
              </>
            )}
          </p>
        </>
      ) : (
        <p>
          Na této instalaci není placená služba dostupná, proto zde nejsou uvedeny údaje
          provozovatele.
        </p>
      )}
    </section>
  );
}

interface LegalProps {
  page: string;
  config: DockConfig;
  /** The browser title of this address. */
  title: string;
  /** A help topic shown on its own instead of the whole help. */
  topicId?: string;
}

/** Help, terms and privacy share one reading layout under the public header. */
export function Legal({ page, config, title, topicId }: LegalProps) {
  const topics = topicId ? configuredHelpTopics(config) : [];
  const topic = topics.find((item) => item.id === topicId);
  const heading = topic?.title ?? pages.find(([path]) => path === page)?.[1];
  const sections =
    !config.selfHosted && (page === 'terms' || page === 'privacy') ? legalSections[page] : null;
  useEffect(() => {
    document.title = title;
  }, [title]);
  useAddressedSection();
  return (
    <div className="docs">
      <LandingNav />
      <div className={`docs-layout${sections ? ' docs-layout-sections' : ''}`}>
        <article className="legal-page">
          <nav className="legal-nav" aria-label="Informace o službě">
            {pages.map(([path, label]) => (
              <a
                key={path}
                href={`/${path}`}
                aria-current={page === path && !topic ? 'page' : undefined}
              >
                {label}
              </a>
            ))}
          </nav>
          <h1>{heading}</h1>
          {page !== 'docs' && <p className="legal-version">Verze {config.legalVersion}</p>}
          {(page === 'terms' || page === 'privacy') &&
            (config.selfHosted ? (
              <IndependentInstallation page={page} config={config} />
            ) : page === 'terms' ? (
              <Terms config={config} />
            ) : (
              <Privacy />
            ))}
          {page === 'docs' && !topic && <Help config={config} />}
          {topic && (
            <HelpTopicPage topic={topic} others={topics.filter((item) => item !== topic)} />
          )}
          <Operator page={page} config={config} />
        </article>
        {sections && (
          <nav className="legal-sections" aria-label="Na této stránce">
            <strong>Na této stránce</strong>
            {sections.map((section) => (
              <a key={section.id} href={`#${section.id}`}>
                {section.title}
              </a>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
