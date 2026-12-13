import { useEffect } from 'react';
import { Guide, GuideList, type GuideContent } from '../features/guides';
import { LandingNav } from '../features/landing';

interface GuidePageProps {
  /** Null shows the list of all articles. */
  guide: GuideContent | null;
  title: string;
}

export function GuidePage({ guide, title }: GuidePageProps) {
  useEffect(() => {
    document.title = title;
  }, [title]);
  return (
    <div className="docs">
      <LandingNav />
      <main className="guides">{guide ? <Guide guide={guide} /> : <GuideList />}</main>
    </div>
  );
}
