import { useCallback, useRef, useState } from 'react';
import { localMessage } from '../api/messages';

/** Runs actions with a shared busy flag, error and message; `run` is stable for effects. */
export function useTask(formatError = localMessage) {
  const [busy, setBusy] = useState(false);
  const pending = useRef(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const run = useCallback(
    async (action: () => Promise<void>) => {
      pending.current++;
      setBusy(true);
      setError('');
      setMessage('');
      try {
        await action();
      } catch (cause) {
        if (!(cause instanceof DOMException && cause.name === 'AbortError'))
          setError(formatError(cause));
      } finally {
        if (--pending.current === 0) setBusy(false);
      }
    },
    [formatError],
  );
  return { busy, error, message, setError, setMessage, run };
}
