import { useState } from 'react';
import { downloadText } from '../vault/downloads';
import { Icon } from './Icon';

/** A recovery key shown once, with the two ways to keep it: copy or download. */
export function RecoverySecret({ value }: { value: string }) {
  const [notice, setNotice] = useState('');
  const handleCopy = () => {
    void navigator.clipboard.writeText(value).then(
      () => setNotice('Klíč je zkopírovaný do schránky.'),
      () => setNotice('Klíč se nepodařilo zkopírovat. Stáhněte si ho nebo opište.'),
    );
  };
  return (
    <div className="recovery-key">
      <code className="recovery-secret">{value}</code>
      <div className="recovery-key-actions">
        <button type="button" className="button secondary" onClick={handleCopy}>
          <Icon name="document" size={16} />
          Kopírovat klíč
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={() => downloadText(value, 'tvuj-doklad-obnovovaci-klic.txt', 'text/plain')}
        >
          <Icon name="download" size={16} />
          Stáhnout klíč
        </button>
      </div>
      {notice && (
        <p className="recovery-key-notice" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
