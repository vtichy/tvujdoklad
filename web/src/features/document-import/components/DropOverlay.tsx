import { createPortal } from 'react-dom';
import { Icon } from '../../../shared/ui/Icon';

/** Covers the page while files are dragged over it and names the list that will receive them. */
export function DropOverlay({ listTitle }: { listTitle: string }) {
  return createPortal(
    <div className="import-drop-overlay" role="status">
      <Icon name="upload" size={24} />
      <strong>Pusťte soubory k importu</strong>
      <span>{listTitle}: ISDOC, PDF nebo fotografie</span>
    </div>,
    document.body,
  );
}
