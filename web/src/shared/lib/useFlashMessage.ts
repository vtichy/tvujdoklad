import { useEffect, useState } from 'react';

const CONFIRMATION_VISIBLE_MS = 6000;

/** The workspace status message. A sentence ending with a full stop clears itself. */
export function useFlashMessage() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message || !message.endsWith('.')) return;
    const id = window.setTimeout(() => setMessage(''), CONFIRMATION_VISIBLE_MS);
    return () => window.clearTimeout(id);
  }, [message]);
  return [message, setMessage] as const;
}
