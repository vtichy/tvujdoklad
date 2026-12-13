import { useEffect, useRef, useState } from 'react';
import { BackupView } from './BackupView';

export function BackupDialog({
  onClose,
  onCloud,
  cloud = false,
}: {
  onClose: () => void;
  onCloud: () => void;
  cloud?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const opener = document.activeElement;
    dialog.current?.showModal();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="archive-decision backup-dialog"
      aria-label="Zálohovat evidenci"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <BackupView onClose={onClose} onCloud={onCloud} cloud={cloud} onBusyChange={setBusy} />
    </dialog>
  );
}
