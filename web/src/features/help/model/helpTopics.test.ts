import { describe, expect, it } from 'vitest';
import {
  helpTopics,
  screenTopicCount,
  searchTopics,
  topicForHash,
  topicsForScreen,
  unknownInstallation,
  type HelpInstallation,
} from './helpTopics';

const hosted: HelpInstallation = {
  aiAvailable: true,
  aiProvider: 'Scaleway',
  aiMonthlyLimit: 50,
  canOrderCloud: true,
  selfHosted: false,
};
const topics = helpTopics(hosted);
const ids = (list: { id: string }[]) => list.map((topic) => topic.id);

describe('help topics', () => {
  it('keeps the anchors that other pages link to', () => {
    expect(ids(topics)).toEqual([
      'prvni-faktura',
      'prijate-doklady',
      'dph',
      'dan-z-prijmu',
      'prehledy-osvc',
      'zalohy',
      'heslo',
      'cloud',
      'telefon',
      'danovy-rozsah',
    ]);
  });

  it('states the monthly AI import limit where AI import is available', () => {
    const received = topics.find((topic) => topic.id === 'prijate-doklady')!;
    expect(received.notes.join(' ')).toContain('Měsíčně máte 50 pokusů');
  });

  it('says AI import is unavailable on an installation without it', () => {
    const received = helpTopics({ ...hosted, aiAvailable: false }).find(
      (topic) => topic.id === 'prijate-doklady',
    )!;
    expect(received.notes).toEqual([
      'AI import zde nyní není dostupný, doklady proto zadávejte ručně.',
    ]);
  });

  it('describes AI import neutrally when the installation is unknown', () => {
    const received = helpTopics(unknownInstallation).find(
      (topic) => topic.id === 'prijate-doklady',
    )!;
    expect(received.notes.join(' ')).toMatch(/^Kde je dostupný AI import/);
  });

  it('leaves the payment step out on a self-hosted installation', () => {
    const steps = (installation: HelpInstallation) =>
      helpTopics(installation).find((topic) => topic.id === 'cloud')!.steps;
    expect(steps(hosted)).toHaveLength(4);
    expect(steps({ ...hosted, selfHosted: true })).toHaveLength(3);
  });

  it('explains the transfer by backup where a subscription cannot be ordered', () => {
    const cloud = helpTopics({ ...hosted, canOrderCloud: false }).find(
      (topic) => topic.id === 'cloud',
    )!;
    expect(cloud.notes[0]).toMatch(/^Nové předplatné zde nyní nelze objednat/);
  });
});

describe('help search', () => {
  it('returns every topic before anything is typed', () => {
    expect(searchTopics(topics, '   ')).toEqual(topics);
  });

  it('finds a topic typed without diacritics or capitals', () => {
    expect(ids(searchTopics(topics, 'KONTROLNI hlaseni'))).toContain('dph');
    expect(ids(searchTopics(topics, 'obnovovaci klic'))).toContain('heslo');
  });

  it('requires every typed word to appear in the topic', () => {
    expect(ids(searchTopics(topics, 'dobropis kontrolním'))).toEqual(['dph']);
  });

  it('returns nothing when no topic mentions the text', () => {
    expect(searchTopics(topics, 'mzdový výměr')).toEqual([]);
  });
});

describe('help for a screen', () => {
  it('puts the topics written for the screen first and keeps the rest', () => {
    const ordered = topicsForScreen(topics, 'vat');
    expect(ids(ordered).slice(0, 2)).toEqual(['dph', 'danovy-rozsah']);
    expect(ordered).toHaveLength(topics.length);
    expect(screenTopicCount(topics, 'vat')).toBe(2);
  });

  it('keeps the usual order on a screen without its own topic', () => {
    expect(topicsForScreen(topics, 'unknown')).toEqual(topics);
    expect(screenTopicCount(topics, 'unknown')).toBe(0);
  });
});

describe('help anchors', () => {
  it('opens a topic by its id', () => {
    expect(topicForHash(topics, '#zalohy')?.id).toBe('zalohy');
  });

  it('opens the topic that took over an older anchor', () => {
    expect(topicForHash(topics, '#predplatne')?.id).toBe('cloud');
    expect(topicForHash(topics, '#sifrovani')?.id).toBe('heslo');
  });

  it('opens nothing for an empty or unknown anchor', () => {
    expect(topicForHash(topics, '')).toBeNull();
    expect(topicForHash(topics, '#neexistuje')).toBeNull();
  });
});
