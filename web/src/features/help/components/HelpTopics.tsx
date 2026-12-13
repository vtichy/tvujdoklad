import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../../shared/ui/Icon';
import { searchTopics, type HelpTopic } from '../model/helpTopics';
import { HelpTopicBody } from './HelpTopicBody';

export interface HelpTopicGroup {
  /** Null for a list that needs no heading. */
  label: string | null;
  topics: HelpTopic[];
}

interface HelpTopicsProps {
  groups: HelpTopicGroup[];
  /** The topic to show opened, for example the one addressed by the page URL. */
  openId: string | null;
  /** Element ids are prefixed so the panel and the page never share an id. */
  idPrefix?: string;
}

/** Searchable help: type a word to narrow the topics, open a topic to read its steps. */
export function HelpTopics({ groups, openId, idPrefix = '' }: HelpTopicsProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string[]>(openId ? [openId] : []);
  useEffect(() => {
    if (openId) setOpen((current) => (current.includes(openId) ? current : [...current, openId]));
  }, [openId]);

  const searching = query.trim() !== '';
  const visible = useMemo(
    () =>
      searching
        ? [
            {
              label: null,
              topics: searchTopics(
                groups.flatMap((group) => group.topics),
                query,
              ),
            },
          ]
        : groups,
    [groups, query, searching],
  );
  const found = visible.reduce((count, group) => count + group.topics.length, 0);

  const handleToggle = (id: string) =>
    setOpen((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );

  return (
    <div className="help-topics">
      <label className="help-search">
        <span className="visually-hidden">Hledat v nápovědě</span>
        <Icon name="search" size={16} />
        <input
          type="search"
          placeholder="Hledat v nápovědě"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <p className="visually-hidden" role="status">
        {searching ? `Nalezená témata: ${found}` : ''}
      </p>
      {found === 0 && (
        <p className="help-empty">
          Tomuto hledání neodpovídá žádné téma. Zkuste jiné slovo, například „záloha“ nebo „DPH“.
        </p>
      )}
      {visible.map(
        (group) =>
          group.topics.length > 0 && (
            <section key={group.label ?? 'all'} className="help-group">
              {group.label && <h2 className="help-group-label">{group.label}</h2>}
              {group.topics.map((topic) => {
                const expanded = open.includes(topic.id);
                const bodyId = `${idPrefix}${topic.id}-obsah`;
                return (
                  <article
                    key={topic.id}
                    id={`${idPrefix}${topic.id}`}
                    className="help-topic"
                    data-open={expanded}
                  >
                    {(topic.anchors ?? []).map((anchor) => (
                      <span key={anchor} id={`${idPrefix}${anchor}`} />
                    ))}
                    <h3>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={bodyId}
                        onClick={() => handleToggle(topic.id)}
                      >
                        <span className="help-topic-title">{topic.title}</span>
                        <span className="help-topic-summary">{topic.summary}</span>
                        <Icon name="chevronDown" size={16} />
                      </button>
                    </h3>
                    <div id={bodyId} hidden={!expanded}>
                      <HelpTopicBody topic={topic} />
                    </div>
                  </article>
                );
              })}
            </section>
          ),
      )}
    </div>
  );
}
