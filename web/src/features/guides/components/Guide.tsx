import { PaymentQr } from './PaymentQr';
import { useState } from 'react';
import { Icon } from '../../../shared/ui/Icon';
import {
  guideImage,
  guideGroups,
  guidePath,
  guidesReviewed,
  type Guide as GuideContent,
} from '../model/guides';
import { InvoiceTemplates } from './InvoiceTemplates';
import { videoGuideSlugs } from '../../../shared/lib/productVideo';
import { VideoPlayer } from '../../../shared/ui/VideoPlayer';

const reviewed = new Date(guidesReviewed).toLocaleDateString('cs-CZ', { timeZone: 'UTC' });

export function Guide({ guide }: { guide: GuideContent }) {
  const [expanded, setExpanded] = useState(false);
  const group = guideGroups.find((group) => group.articles.includes(guide));
  const sections = guide.sections.map((section) => ({
    ...section,
    id: section.heading
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-$/, ''),
  }));
  return (
    <article className="guide-article">
      <header>
        <nav aria-label="Cesta k návodu">
          <a href="/navody">Návody</a>
          <Icon name="chevronRight" size={14} />
          {group && <a href={'/navody#' + group.id}>{group.title}</a>}
        </nav>
        <h1>{guide.title}</h1>
        <p>{guide.lead}</p>
        <div>
          Tvůj Doklad · Aktualizováno <time dateTime={guidesReviewed}>{reviewed}</time>
        </div>
      </header>
      <nav className="guide-contents" aria-label="Obsah návodu">
        <strong>V tomto návodu</strong>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="guide-links"
          onClick={() => setExpanded(!expanded)}
        >
          V tomto návodu <Icon name="chevronDown" />
        </button>
        <div id="guide-links">
          {guide.slug === 'vzor-faktury' && <a href="#sablony">Stáhnout šablony faktur</a>}
          {guide.slug === 'qr-platba-na-fakture' && <a href="#generator">Vytvořit QR platbu</a>}
          {sections.map((section) => (
            <a key={section.id} href={'#' + section.id}>
              {section.heading}
            </a>
          ))}
          {guide.questions.length > 0 && <a href="#otazky">Časté otázky</a>}
          {guide.sources.length > 0 && <a href="#zdroje">Zdroje</a>}
        </div>
      </nav>
      <div className="guide-body">
        {guide.slug === 'vzor-faktury' && <InvoiceTemplates />}
        {guide.slug === 'qr-platba-na-fakture' && <PaymentQr />}
        {videoGuideSlugs.includes(guide.slug) ? (
          <VideoPlayer />
        ) : (
          <img className="guide-photo" src={guideImage(guide)} alt="" width="1200" height="800" />
        )}
        {sections.map((section) => (
          <section key={section.id} id={section.id}>
            <h2>{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {section.steps && (
              <ol>
                {section.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            )}
            {section.items && (
              <ul>
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {section.link && (
              <a className="guide-link" href={section.link.href}>
                {section.link.label} <Icon name="arrow" size={16} />
              </a>
            )}
          </section>
        ))}
        {guide.questions.length > 0 && (
          <section id="otazky">
            <h2>Časté otázky</h2>
            {guide.questions.map(({ question, answer }) => (
              <details key={question}>
                <summary>
                  {question}
                  <Icon name="chevronDown" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </section>
        )}
        {guide.sources.length > 0 && (
          <section id="zdroje">
            <h2>Zdroje a upozornění</h2>
            <p>
              Návod shrnuje obecná pravidla a nenahrazuje daňové poradenství. Ve sporném případě
              rozhoduje znění zákona a stanovisko finančního úřadu.
            </p>
            {guide.sources.map((source) => (
              <a className="guide-link" key={source.href} href={source.href}>
                {source.label}
                <Icon name="external" size={16} />
              </a>
            ))}
          </section>
        )}

        <section>
          <h2>Související návody</h2>
          {group?.articles
            .filter((other) => other !== guide)
            .map((other) => (
              <a className="guide-row" key={other.slug} href={guidePath(other)}>
                {other.title}
                <Icon name="arrow" />
              </a>
            ))}
        </section>
      </div>
    </article>
  );
}
