import type { HelpTopic } from '../model/helpTopics';
import { HelpTopicBody } from './HelpTopicBody';

interface HelpTopicPageProps {
  topic: HelpTopic;
  /** The other topics, linked below this one. */
  others: HelpTopic[];
}

/** One help topic on an address of its own, with every explanation unfolded. */
export function HelpTopicPage({ topic, others }: HelpTopicPageProps) {
  return (
    <>
      <p className="help-lead">{topic.summary}</p>
      <HelpTopicBody topic={topic} unfolded />
      <a className="button primary large" href="/app">
        Otevřít aplikaci
      </a>
      <h2>Další témata nápovědy</h2>
      <ul>
        {others.map((other) => (
          <li key={other.id}>
            <a href={`/docs/${other.id}`}>{other.title}</a>
          </li>
        ))}
      </ul>
    </>
  );
}
