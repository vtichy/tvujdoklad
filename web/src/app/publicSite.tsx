import { renderToString } from 'react-dom/server';
import { formatCzechTypographyHtml } from '../shared/lib/czechTypography';
import {
  guideAt,
  guideImage,
  guidePath,
  guides,
  guidesReviewed,
  type GuideContent,
} from '../features/guides';
import { helpTopicPath, helpTopics, unknownInstallation } from '../features/help';
import { landingFeatures, landingQuestions } from '../features/landing';
import type { DockConfig } from '../shared/api/client';
import {
  productVideo,
  videoGuideSlugs,
  videoWatchUrl,
  youtubeChannelUrl,
} from '../shared/lib/productVideo';
import { publicPages, type PublicPage as PageText } from '../shared/lib/publicPages';
import { PublicPage } from './PublicPage';
import { pageText, publicPaths } from './publicRoutes';
import {
  guideText,
  indexNowKey,
  llmsFullText,
  llmsText,
  robotsText,
  sitemapXml,
} from './siteFiles';

export interface PublicSite {
  /** Responses by path: the public pages and the files written for crawlers. */
  files: Record<string, { type: string; body: string }>;
  /** The page sent with status 404 for any other address. */
  notFound: string;
}

const notFoundText: PageText = { title: 'Stránka nenalezena · Tvůj Doklad', description: '' };

const attribute = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// A closing tag inside the data must not end the script element that carries it.
const embedded = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

function offers(config: DockConfig) {
  const free = { '@type': 'Offer', name: 'V zařízení', price: '0', priceCurrency: 'CZK' };
  if (config.selfHosted || !config.registrationOpen || !config.billingEnabled) return [free];
  return [
    free,
    {
      '@type': 'Offer',
      name: 'Cloud, měsíční předplatné',
      price: config.monthlyTotalCzk.toFixed(2),
      priceCurrency: 'CZK',
    },
    {
      '@type': 'Offer',
      name: 'Cloud, roční předplatné',
      price: config.annualTotalCzk.toFixed(2),
      priceCurrency: 'CZK',
    },
  ];
}

const questionData = (questions: { question: string; answer: string }[]) => ({
  '@type': 'FAQPage',
  mainEntity: questions.map(({ question, answer }) => ({
    '@type': 'Question',
    name: question,
    acceptedAnswer: { '@type': 'Answer', text: answer },
  })),
});

const repositoryUrl = 'https://github.com/vtichy/tvujdoklad';
const profiles = [repositoryUrl, youtubeChannelUrl];

/** The walkthrough with its chapters, so search can show the video and jump to a chapter. */
const videoData = (origin: string) => {
  const { chapters, durationSeconds } = productVideo;
  return {
    '@type': 'VideoObject',
    name: productVideo.title,
    description: productVideo.description,
    thumbnailUrl: origin + productVideo.thumbnail,
    uploadDate: productVideo.uploaded,
    duration: `PT${Math.floor(durationSeconds / 60)}M${durationSeconds % 60}S`,
    embedUrl: `https://www.youtube.com/embed/${productVideo.youtubeId}`,
    url: videoWatchUrl(),
    inLanguage: 'cs',
    hasPart: chapters.map((chapter, index) => ({
      '@type': 'Clip',
      name: chapter.title,
      startOffset: chapter.startSeconds,
      endOffset: chapters[index + 1]?.startSeconds ?? durationSeconds,
      url: videoWatchUrl(chapter.startSeconds),
    })),
  };
};

/** What search engines should know about the product beyond the visible text. */
const productData = (config: DockConfig, origin: string) => [
  { '@type': 'WebSite', url: `${origin}/`, name: 'Tvůj Doklad', inLanguage: 'cs' },
  {
    '@type': 'Organization',
    name: 'Tvůj Doklad',
    url: `${origin}/`,
    sameAs: profiles,
    ...(config.contactEmail ? { email: config.contactEmail } : {}),
  },
  {
    '@type': 'SoftwareApplication',
    name: 'Tvůj Doklad',
    url: `${origin}/`,
    image: `${origin}/og.png`,
    description: publicPages['/'].description,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    inLanguage: 'cs',
    isAccessibleForFree: true,
    license: 'https://www.gnu.org/licenses/agpl-3.0.html',
    sameAs: profiles,
    softwareHelp: { '@type': 'WebPage', url: `${origin}/docs` },
    featureList: landingFeatures(config.aiAvailable).map((feature) => feature.title),
    offers: offers(config),
  },
  questionData(landingQuestions(config.selfHosted)),
  videoData(origin),
];

const guideData = (guide: GuideContent, url: string, origin: string) => [
  {
    '@type': 'Article',
    url,
    headline: guide.title,
    isAccessibleForFree: true,
    articleSection: guide.sections.map((section) => section.heading),
    citation: guide.sources.map((source) => source.href),
    description: pageText(guidePath(guide))?.description,
    inLanguage: 'cs',
    dateModified: guidesReviewed,
    mainEntityOfPage: url,
    image: origin + guideImage(guide),
    author: { '@type': 'Organization', name: 'Tvůj Doklad', url: `${origin}/` },
    publisher: { '@type': 'Organization', name: 'Tvůj Doklad', url: `${origin}/` },
  },
  {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Návody', item: `${origin}/navody` },
      { '@type': 'ListItem', position: 2, name: guide.title, item: url },
    ],
  },
  ...(guide.questions.length ? [questionData(guide.questions)] : []),
  ...(videoGuideSlugs.includes(guide.slug) ? [videoData(origin)] : []),
];

function collectionData(origin: string) {
  return [
    {
      '@type': 'CollectionPage',
      url: origin + '/navody',
      name: publicPages['/navody'].title,
      inLanguage: 'cs',
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: guides.map((guide, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: guide.title,
          url: origin + guidePath(guide),
        })),
      },
    },
  ];
}

const topics = helpTopics(unknownInstallation);

const helpTopicData = (title: string, url: string, origin: string) => [
  {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Nápověda', item: `${origin}/docs` },
      { '@type': 'ListItem', position: 2, name: title, item: url },
    ],
  },
];

function head(path: string | null, text: PageText, config: DockConfig, origin: string) {
  if (path === null) return '<meta name="robots" content="noindex" />';
  const url = attribute(origin + path);
  const guide = guideAt(path);
  const topic = topics.find((item) => helpTopicPath(item) === path) ?? null;
  const data =
    path === '/'
      ? productData(config, origin)
      : path === '/navody'
        ? collectionData(origin)
        : guide
          ? guideData(guide, origin + path, origin)
          : topic
            ? helpTopicData(topic.title, origin + path, origin)
            : null;
  return [
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${guide ? 'article' : 'website'}" />`,
    '<meta property="og:site_name" content="Tvůj Doklad" />',
    '<meta property="og:locale" content="cs_CZ" />',
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${attribute(text.title)}" />`,
    `<meta property="og:description" content="${attribute(text.description)}" />`,
    `<meta property="og:image" content="${attribute(origin)}${guide ? guideImage(guide) : '/og.png'}" />`,
    '<meta property="og:image:width" content="1200" />',
    guide
      ? '<meta name="robots" content="max-image-preview:large" />'
      : '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<link rel="alternate" type="text/markdown" href="${guide ? url + '.md' : attribute(origin) + '/llms.txt'}" />`,
    data
      ? `<script type="application/ld+json">${embedded({ '@context': 'https://schema.org', '@graph': data })}</script>`
      : '',
  ].join('\n    ');
}

/** The built page shell filled with one rendered page; a null path is the not-found page. */
function page(template: string, path: string | null, config: DockConfig, origin: string) {
  const text = (path === null ? null : pageText(path)) ?? notFoundText;
  const content = formatCzechTypographyHtml(
    renderToString(
      <PublicPage
        path={path ?? ''}
        config={config}
        configState="ready"
        onRetryConfig={() => undefined}
      />,
    ),
  );
  return template
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${attribute(text.title)}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/,
      () => `<meta name="description" content="${attribute(text.description)}" />`,
    )
    .replace('</head>', () => `  ${head(path, text, config, origin)}\n  </head>`)
    .replace(
      '<div id="root"></div>',
      () =>
        `<div id="root">${content}</div>\n    <script type="application/json" id="service-config">${embedded(config)}</script>`,
    );
}

/**
 * Everything the server answers outside the application and the API, rendered once from the
 * built page shell, the configuration of this installation and its public origin.
 */
export function publicSite(template: string, config: DockConfig, origin: string): PublicSite {
  const html = 'text/html; charset=utf-8';
  const text = 'text/plain; charset=utf-8';
  return {
    files: {
      ...Object.fromEntries(
        publicPaths.map((path) => [
          path,
          { type: html, body: page(template, path, config, origin) },
        ]),
      ),
      ...Object.fromEntries(
        guides.map((guide) => [
          guidePath(guide) + '.md',
          { type: 'text/markdown; charset=utf-8', body: guideText(guide, origin) },
        ]),
      ),
      '/robots.txt': { type: text, body: robotsText(origin) },
      '/sitemap.xml': { type: 'application/xml; charset=utf-8', body: sitemapXml(origin) },
      '/llms.txt': { type: text, body: llmsText(config, origin) },
      '/llms-full.txt': { type: text, body: llmsFullText(config, origin) },
      [`/${indexNowKey}.txt`]: { type: text, body: indexNowKey },
    },
    notFound: page(template, null, config, origin),
  };
}
