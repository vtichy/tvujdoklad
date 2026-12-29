import { useEffect, useState } from 'react';

const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;

/**
 * Accepts files dropped anywhere on the page. Without this, a file dropped beside a small target
 * would be opened by the browser in place of the application.
 * While a dialog is open, dropped files are ignored.
 */
export function useFileDrop(onFiles: (files: File[]) => void) {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const dialogOpen = () => document.querySelector('dialog[open]') !== null;

    const dragOver = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      const accepted = !dialogOpen();
      event.dataTransfer!.dropEffect = accepted ? 'copy' : 'none';
      setDragging(accepted);
    };
    const dragLeave = (event: DragEvent) => {
      // Moving between elements also fires dragleave. Only leaving the window has no related target.
      if (event.relatedTarget === null) setDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      setDragging(false);
      const files = Array.from(event.dataTransfer!.files);
      if (files.length && !dialogOpen()) onFiles(files);
    };

    window.addEventListener('dragover', dragOver);
    window.addEventListener('dragleave', dragLeave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', dragOver);
      window.removeEventListener('dragleave', dragLeave);
      window.removeEventListener('drop', drop);
    };
  }, [onFiles]);

  return dragging;
}
