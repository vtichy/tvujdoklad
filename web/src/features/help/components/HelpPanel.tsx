import { useEffect, useMemo, useRef } from 'react';
import { Icon } from '../../../shared/ui/Icon';
import {
  helpTopics,
  screenTopicCount,
  topicsForScreen,
  unknownInstallation,
} from '../model/helpTopics';
import { HelpTopics, type HelpTopicGroup } from './HelpTopics';

interface HelpPanelProps {
  /** The workspace screen the owner is on; its topics open first. */
  screen: string;
  onClose: () => void;
}

/** Help beside the work: a side panel that keeps the current screen in place. */
export function HelpPanel({ screen, onClose }: HelpPanelProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement;
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  const groups = useMemo<HelpTopicGroup[]>(() => {
    const ordered = topicsForScreen(helpTopics(unknownInstallation), screen);
    const own = screenTopicCount(ordered, screen);
    if (own === 0) return [{ label: null, topics: ordered }];
    return [
      { label: 'K této obrazovce', topics: ordered.slice(0, own) },
      { label: 'Další témata', topics: ordered.slice(own) },
    ];
  }, [screen]);
  const firstOwn = groups.length > 1 ? (groups[0]?.topics[0]?.id ?? null) : null;

  return (
    <dialog
      ref={dialog}
      className="drawer help-panel"
      aria-labelledby="help-panel-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="help-panel-inner">
        <header className="help-panel-head">
          <h1 id="help-panel-title">Nápověda</h1>
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Zavřít nápovědu"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="help-panel-body">
          <HelpTopics groups={groups} openId={firstOwn} idPrefix="napoveda-" />
        </div>
        <footer className="help-panel-foot">
          <a href="/docs" target="_blank" rel="noreferrer">
            Celá nápověda
            <Icon name="external" size={15} />
          </a>
        </footer>
      </div>
    </dialog>
  );
}
