import type { HelpBlock, HelpLink, HelpTopic } from '../model/helpTopics';

function TopicLink({ link }: { link: HelpLink }) {
  const external = /^https?:/.test(link.href);
  return (
    <a
      className="help-link"
      href={link.href}
      target={external ? '_blank' : undefined}
      rel={external ? 'noreferrer' : undefined}
    >
      {link.label}
    </a>
  );
}

function Block({ block, open }: { block: HelpBlock; open: boolean }) {
  return (
    <details className="disclosure help-block" open={open}>
      <summary>{block.title}</summary>
      <div>
        {block.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        {block.items && (
          <ul>
            {block.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
        {block.link && <TopicLink link={block.link} />}
      </div>
    </details>
  );
}

/**
 * One topic opened: the steps first, then the facts to keep in mind, then the special cases,
 * which a page of its own shows unfolded.
 */
export function HelpTopicBody({
  topic,
  unfolded = false,
}: {
  topic: HelpTopic;
  unfolded?: boolean;
}) {
  return (
    <div className="help-topic-body">
      {topic.steps.length > 0 && (
        <ol className="help-steps">
          {topic.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {topic.notes.map((note) => (
        <p key={note} className="help-note">
          {note}
        </p>
      ))}
      {topic.details.length > 0 && (
        <div className="help-blocks">
          {topic.details.map((block) => (
            <Block key={block.title} block={block} open={unfolded} />
          ))}
        </div>
      )}
      {topic.link && <TopicLink link={topic.link} />}
    </div>
  );
}
