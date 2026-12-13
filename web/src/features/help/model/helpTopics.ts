import type { DockConfig } from '../../../shared/api/client';
import { dataTopics } from './helpTopicsData';
import { workTopics } from './helpTopicsWork';

/** A workspace screen a topic belongs to; the in-app panel opens those topics first. */
type HelpScreen =
  | 'overview'
  | 'issued'
  | 'received'
  | 'receipts'
  | 'payments'
  | 'contacts'
  | 'vat'
  | 'incomeTax'
  | 'activity'
  | 'data'
  | 'profile'
  | 'issuer';

export interface HelpLink {
  href: string;
  label: string;
}

/** A titled explanation shown collapsed under the steps: a limit, a rule or a special case. */
export interface HelpBlock {
  title: string;
  paragraphs: string[];
  items?: string[];
  link?: HelpLink;
}

export interface HelpTopic {
  id: string;
  /** Older anchors that other pages still link to; they open this topic as well. */
  anchors?: string[];
  title: string;
  summary: string;
  /** Longer summary shown in search results on the topic's standalone page. */
  description: string;
  screens: HelpScreen[];
  /** Ordered steps that use the button names shown in the application. */
  steps: string[];
  /** Short facts that stay visible below the steps. */
  notes: string[];
  details: HelpBlock[];
  link?: HelpLink;
}

/** What this installation offers; null where the caller does not know. */
export interface HelpInstallation {
  aiAvailable: boolean | null;
  aiProvider: string;
  aiMonthlyLimit: number;
  canOrderCloud: boolean | null;
  selfHosted: boolean | null;
  emailEnabled?: boolean;
}

export const unknownInstallation: HelpInstallation = {
  aiAvailable: null,
  aiProvider: '',
  aiMonthlyLimit: 0,
  canOrderCloud: null,
  selfHosted: null,
};

/** The topics of an installation whose configuration is known. */
export const configuredHelpTopics = (config: DockConfig): HelpTopic[] =>
  helpTopics({
    aiAvailable: config.aiAvailable,
    aiProvider: config.aiProvider ?? '',
    aiMonthlyLimit: config.aiMonthlyLimit,
    canOrderCloud: config.registrationOpen && (config.billingEnabled || config.selfHosted),
    emailEnabled: config.emailEnabled,
    selfHosted: config.selfHosted,
  });

export const helpTopicPath = (topic: HelpTopic) => `/docs/${topic.id}`;

export function helpTopics(installation: HelpInstallation): HelpTopic[] {
  return [...workTopics(installation), ...dataTopics(installation)];
}

const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const topicText = (topic: HelpTopic) =>
  plain(
    [
      topic.title,
      topic.summary,
      ...topic.steps,
      ...topic.notes,
      ...topic.details.flatMap((block) => [
        block.title,
        ...block.paragraphs,
        ...(block.items ?? []),
      ]),
    ].join(' '),
  );

/** Topics containing every typed word, ignoring case and Czech diacritics. */
export function searchTopics(topics: HelpTopic[], query: string): HelpTopic[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return topics;
  return topics.filter((topic) => {
    const text = topicText(topic);
    return words.every((word) => text.includes(word));
  });
}

/** The same topics with those written for the given screen first. */
export function topicsForScreen(topics: HelpTopic[], screen: string): HelpTopic[] {
  const belongs = (topic: HelpTopic) => topic.screens.some((item) => item === screen);
  return [...topics.filter(belongs), ...topics.filter((topic) => !belongs(topic))];
}

/** How many topics were written for the given screen. */
export function screenTopicCount(topics: HelpTopic[], screen: string): number {
  return topics.filter((topic) => topic.screens.some((item) => item === screen)).length;
}

/** The topic addressed by a URL hash, through its id or one of its older anchors. */
export function topicForHash(topics: HelpTopic[], hash: string): HelpTopic | null {
  const anchor = decodeURIComponent(hash.replace(/^#/, ''));
  if (!anchor) return null;
  return (
    topics.find((topic) => topic.id === anchor || (topic.anchors ?? []).includes(anchor)) ?? null
  );
}
