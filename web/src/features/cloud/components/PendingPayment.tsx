interface PendingPaymentProps {
  checkoutUrl: string | null;
  busy: boolean;
  onVerify: () => void;
}

export function PendingPayment({ checkoutUrl, busy, onVerify }: PendingPaymentProps) {
  return (
    <div className="cloud-pending" role="status">
      <p>
        Platba zatím není potvrzená. Pokud jste už zaplatili, zvolte Ověřit platbu. Jinak platbu
        dokončete.
      </p>
      <div className="cloud-pending-actions">
        <button className="button primary large" disabled={busy} onClick={onVerify}>
          Ověřit platbu
        </button>
        {checkoutUrl && (
          <a className="button secondary large" href={checkoutUrl}>
            Dokončit platbu
          </a>
        )}
      </div>
    </div>
  );
}
