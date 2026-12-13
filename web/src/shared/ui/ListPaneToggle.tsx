import { IconChevronLeft, IconChevronRight } from './editorIcons';

interface ListPaneToggleProps {
  collapsed: boolean;
  placement: 'header' | 'rail';
  onToggle: () => void;
}

/** Hides or shows the list beside an editor; rendered once in the rail and once in the header. */
export function ListPaneToggle({ collapsed, placement, onToggle }: ListPaneToggleProps) {
  const label = collapsed ? 'Zobrazit seznam' : 'Skrýt seznam';
  return (
    <button
      type="button"
      className={`btn btn-icon pane-list-toggle pane-list-toggle--${placement}`}
      aria-label={label}
      aria-pressed={collapsed}
      title={label}
      onClick={onToggle}
    >
      {collapsed ? <IconChevronRight /> : <IconChevronLeft />}
    </button>
  );
}
