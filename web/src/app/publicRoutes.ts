import { guideAt, guidePath, guides } from '../features/guides';
import { helpTopicPath, helpTopics, unknownInstallation } from '../features/help';
import { publicPages, type PublicPage } from '../shared/lib/publicPages';

// Titles and addresses of help topics are the same on every installation.
const topics = helpTopics(unknownInstallation);

/** Every address the public web answers. */
export const publicPaths = [
  ...Object.keys(publicPages),
  ...guides.map(guidePath),
  ...topics.map(helpTopicPath),
];

/** The title and description of a public address; null where no page lives. */
export function pageText(path: string): PublicPage | null {
  if (Object.hasOwn(publicPages, path)) return publicPages[path];
  const guide = guideAt(path);
  if (guide?.slug === 'vzor-faktury')
    return {
      title: 'Vzor faktury ke stažení pro Word i PDF · Tvůj Doklad',
      description: guide.description,
    };
  if (guide?.slug === 'qr-platba-na-fakture')
    return {
      title: 'Generátor QR platby na fakturu zdarma · Tvůj Doklad',
      description:
        'Vytvořte si QR kód pro platbu v korunách a stáhněte ho jako obrázek PNG. Stačí účet příjemce, částka a variabilní symbol.',
    };
  if (guide) return { title: `${guide.title} · Tvůj Doklad`, description: guide.description };
  const topic = topics.find((item) => helpTopicPath(item) === path);
  return topic
    ? { title: `${topic.title} · Nápověda Tvůj Doklad`, description: topic.description }
    : null;
}
