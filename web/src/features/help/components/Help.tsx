import { useEffect, useMemo, useState } from 'react';
import type { DockConfig } from '../../../shared/api/client';
import { configuredHelpTopics, topicForHash } from '../model/helpTopics';
import { HelpTopics } from './HelpTopics';

/** The public help centre: every topic, searchable, with the addressed topic opened. */
export function Help({ config }: { config: DockConfig }) {
  const topics = useMemo(() => configuredHelpTopics(config), [config]);
  // The server renders the page without an address fragment; the browser supplies it afterwards.
  const [hash, setHash] = useState('');
  useEffect(() => {
    const handleHash = () => setHash(location.hash);
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);
  const addressed = topicForHash(topics, hash);
  const addressedId = addressed?.id ?? null;
  useEffect(() => {
    if (addressedId) document.getElementById(addressedId)?.scrollIntoView?.({ block: 'start' });
  }, [addressedId]);

  return (
    <>
      <p className="help-lead">
        Postupy používají názvy tlačítek z aplikace. Vyberte téma, nebo napište, co hledáte.
      </p>
      <HelpTopics groups={[{ label: null, topics }]} openId={addressedId} />
      <a className="button primary large" href="/app">
        Otevřít aplikaci
      </a>
    </>
  );
}
