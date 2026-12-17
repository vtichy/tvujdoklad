export const youtubeChannelUrl = 'https://www.youtube.com/@tvujdoklad';

export interface VideoChapter {
  title: string;
  startSeconds: number;
}

/** The product walkthrough published on the YouTube channel, shown on the landing page and VAT guides. */
export const productVideo = {
  youtubeId: '91xaIZyyuAs',
  title: 'Přiznání k DPH a kontrolní hlášení zdarma | Fakturace pro OSVČ',
  description:
    'Fakturace, přiznání k DPH a kontrolní hlášení zdarma a bez registrace: faktura s QR platbou, výpočet DPH za období, stažení souborů pro finanční úřad a šifrovaná záloha. Ukázková evidence se smyšlenými údaji.',
  thumbnail: '/videa/priznani-k-dph-zdarma.webp',
  uploaded: '2026-12-17T19:44:00+01:00',
  durationSeconds: 107,
  chapters: [
    { title: 'Úvod', startSeconds: 0 },
    { title: 'Start bez registrace a údaje z ARES', startSeconds: 19 },
    { title: 'Faktura s QR platbou a stav úhrad', startSeconds: 30 },
    { title: 'Přiznání k DPH a kontrolní hlášení', startSeconds: 53 },
    { title: 'Kde jsou vaše data', startSeconds: 73 },
    { title: 'Cloud a jak začít', startSeconds: 84 },
  ] satisfies VideoChapter[],
};

/** Guides whose subject the walkthrough shows. */
export const videoGuideSlugs = ['priznani-k-dph', 'kontrolni-hlaseni'];

export const videoWatchUrl = (startSeconds = 0) =>
  `https://www.youtube.com/watch?v=${productVideo.youtubeId}` +
  (startSeconds ? `&t=${startSeconds}s` : '');

export const videoTimeLabel = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export const videoDurationLabel = () => videoTimeLabel(productVideo.durationSeconds);
