import {
  invoiceTemplates,
  templateFormats,
  guideAt,
  guidePath,
  guides,
  guidesReviewed,
  type GuideContent,
} from '../features/guides';
import { configuredHelpTopics, helpTopicPath, type HelpTopic } from '../features/help';
import { landingFeatures } from '../features/landing';
import type { DockConfig } from '../shared/api/client';
import { publicPages } from '../shared/lib/publicPages';
import { publicPaths } from './publicRoutes';

const czk = (value: number) => value.toLocaleString('cs-CZ');

/** Public key served at `/<key>.txt` to verify IndexNow notifications for Bing and Seznam. */
export const indexNowKey = 'c8f4a91e7b2d4063a5e18f3c9d70b24a';

/** Crawlers may read the public pages; the application and the API hold nothing for them. */
export const robotsText = (origin: string) =>
  `User-agent: *\nAllow: /\nDisallow: /app\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;

export const sitemapXml = (origin: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${publicPaths
    .map(
      (path) =>
        `  <url><loc>${origin}${path}</loc>${guideAt(path) ? `<lastmod>${guidesReviewed}</lastmod>` : ''}</url>\n`,
    )
    .join('')}</urlset>\n`;

function cloudPrice(config: DockConfig) {
  const price = `Cloud stojí ${czk(config.syncPriceCzk)} Kč měsíčně nebo ${czk(config.annualPriceCzk)} Kč ročně bez DPH (${czk(config.monthlyTotalCzk)} Kč a ${czk(config.annualTotalCzk)} Kč včetně DPH).`;
  return config.billingEnabled && config.registrationOpen
    ? price
    : `${price} Předplatné teď nelze objednat.`;
}

/** The product in plain Markdown for language models, following the llms.txt convention. */
export function llmsText(config: DockConfig, origin: string) {
  const cloud = [
    'Cloud přidává přístup k dokladům z počítače i telefonu, automatické ukládání evidence, příloh a historie a 1 GB šifrovaného úložiště.',
    config.aiAvailable
      ? 'Součástí je AI import účtenek a přijatých faktur z PDF a fotografií.'
      : '',
    config.selfHosted ? '' : cloudPrice(config),
  ];
  return `# Tvůj Doklad

> ${publicPages['/'].description}

Tvůj Doklad je webová aplikace v češtině pro české živnostníky (OSVČ), plátce i neplátce DPH. Neplátce DPH v ní vidí jen faktury, úhrady a daň z příjmů. Daňové soubory si uživatel sám zkontroluje a podá; aplikace je nepodává a nenahrazuje daňové poradenství.

## Co v aplikaci uděláte

${landingFeatures(config.aiAvailable)
  .map(
    (feature) =>
      `- **${feature.title}** (${feature.cadence.toLowerCase()}): ${feature.description}`,
  )
  .join('\n')}

## Bezplatné funkce

- Bez limitu počtu faktur, dobropisů, úhrad ani odběratelů v bezplatné verzi.
- Funguje bez registrace a bez založení účtu; účet je potřeba jen pro volitelný cloud.
- Evidence je zašifrovaná v zařízení pomocí AES-256-GCM; ani u cloudového účtu provozovatel nemá klíč k datům.
- Pro plátce DPH obsahuje zdarma také evidenci přijatých dokladů a export přiznání k DPH, kontrolního hlášení a souhrnného hlášení (XML do EPO).
- Otevřený zdrojový kód pod licencí AGPL-3.0-or-later s možností provozu na vlastním serveru.

## Pro koho se hodí a pro koho ne

- Hodí se pro: české živnostníky (OSVČ), plátce i neplátce DPH, kteří vystavují tuzemské faktury v korunách nebo faktury za služby pro firmy v zahraničí, evidují úhrady, připravují měsíční nebo čtvrtletní DPH a kontrolní hlášení do EPO, nebo počítají daň z příjmů s výdajovým paušálem.
- Nehodí se pro: firmy vedoucí podvojné účetnictví nebo mzdy, režim jednoho správního místa (OSS), tuzemské přenesení daňové povinnosti, zálohové faktury, tuzemské faktury v cizí měně a automatické párování bankovních výpisů.

## Cena

- V zařízení: 0 Kč, bez registrace a bez omezení počtu dokladů. Evidence je zašifrovaná v prohlížeči a zálohu si uživatel stahuje sám.
- ${cloud.filter(Boolean).join(' ')}
- Zdrojový kód je veřejný pod licencí AGPL-3.0-or-later a aplikaci lze provozovat na vlastním serveru.

## Stránky

- [Úvodní stránka](${origin}/): ${publicPages['/'].description}
- [Návody pro OSVČ](${origin}/navody): šablony faktur pro Word a PDF a generátor QR platby.
- [Nápověda](${origin}/docs): ${publicPages['/docs'].description}
- [Návody a nápověda v jednom souboru](${origin}/llms-full.txt): všechny návody a postupy jako Markdown.
- [Podmínky služby](${origin}/terms): ${publicPages['/terms'].description}
- [Soukromí a cookies](${origin}/privacy): ${publicPages['/privacy'].description}
- [Aplikace](${origin}/app): otevře se bez registrace.
- [Zdrojový kód na GitHubu](https://github.com/vtichy/tvujdoklad)

## Návody

${guides.map((guide) => `- [${guide.title}](${origin}${guidePath(guide)}): ${guide.description}`).join('\n')}
`;
}

function topicText(topic: HelpTopic, origin: string) {
  const steps = topic.steps.map((step, index) => `${index + 1}. ${step}`).join('\n');
  const details = topic.details.map((block) =>
    [
      `### ${block.title}`,
      ...block.paragraphs,
      (block.items ?? []).map((item) => `- ${item}`).join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  );
  return [
    `## [${topic.title}](${origin}${helpTopicPath(topic)})`,
    topic.summary,
    steps,
    ...topic.notes,
    ...details,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function guideText(guide: GuideContent, origin: string) {
  const sections = guide.sections.map((section) =>
    [
      `### ${section.heading}`,
      ...section.paragraphs,
      (section.steps ?? []).map((step, index) => `${index + 1}. ${step}`).join('\n'),
      (section.items ?? []).map((item) => `- ${item}`).join('\n'),
      section.link && `[${section.link.label}](${origin}${section.link.href})`,
    ]
      .filter(Boolean)
      .join('\n\n'),
  );
  const questions = guide.questions.map(({ question, answer }) => `### ${question}\n\n${answer}`);
  const sources = guide.sources.map((source) => `- [${source.label}](${source.href})`).join('\n');
  return [
    `## [${guide.title}](${origin}${guidePath(guide)})`,
    `Tvůj Doklad · ${guidesReviewed}`,
    guide.lead,
    guide.slug === 'vzor-faktury' &&
      [
        templateFormats,
        ...invoiceTemplates.map(
          ({ title, path }) =>
            `- ${title}: [Word](${origin}${path}.docx), [vyplnitelné PDF](${origin}${path}.pdf)`,
        ),
      ].join('\n'),
    guide.slug === 'qr-platba-na-fakture' &&
      `[Generátor QR platby](${origin}${guidePath(guide)}#generator)`,
    ...sections,
    ...questions,
    sources && `### Zdroje\n\n${sources}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** The short description followed by every guide and help topic. */
export const llmsFullText = (config: DockConfig, origin: string) =>
  `${llmsText(config, origin)}\n# Návody\n\n${guides.map((guide) => guideText(guide, origin)).join('\n\n')}\n\n# Nápověda\n\n${configuredHelpTopics(
    config,
  )
    .map((topic) => topicText(topic, origin))
    .join('\n\n')}\n`;
