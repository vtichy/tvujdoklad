const invoices = [
  {
    number: 'V-2026-0047',
    partner: 'Horizont Servis s.r.o.',
    amount: '49 988,00 Kč',
    state: 'Neuhrazeno',
    tone: '',
  },
  {
    number: 'V-2026-0046',
    partner: 'Epsilon Studio s.r.o.',
    amount: '25 788,00 Kč',
    state: 'Uhrazeno',
    tone: 'success',
  },
  {
    number: 'V-2026-0045',
    partner: 'Kobalt Engineering a.s.',
    amount: '72 600,00 Kč',
    state: 'Uhrazeno částečně',
    tone: 'warning',
  },
  {
    number: 'V-2026-0044',
    partner: 'Integral Media s.r.o.',
    amount: '14 723,00 Kč',
    state: 'Uhrazeno',
    tone: 'success',
  },
] as const;

const vat = [
  ['Daň na výstupu', '34 262,00 Kč'],
  ['Odpočet na vstupu', '6 804,00 Kč'],
] as const;

/** A static picture of the application at work, built from the same parts and synthetic data. */
export function ProductPreview() {
  return (
    <figure className="preview" aria-label="Ukázka aplikace s ukázkovými daty">
      <div className="preview-panel preview-invoices">
        <div className="preview-head">
          <strong>Vydané faktury</strong>
          <span className="chip plain">Ukázková data</span>
        </div>
        <ul>
          {invoices.map((invoice) => (
            <li key={invoice.number}>
              <div>
                <b>{invoice.number}</b>
                <span>{invoice.partner}</span>
              </div>
              <div>
                <b className="tabular">{invoice.amount}</b>
                <span className={`chip ${invoice.tone}`}>{invoice.state}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="preview-panel preview-vat">
        <div className="preview-head">
          <strong>DPH za listopad 2026</strong>
        </div>
        <dl>
          {vat.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className="tabular">{value}</dd>
            </div>
          ))}
          <div className="preview-vat-total">
            <dt>Daň k úhradě</dt>
            <dd className="tabular">27 458,00 Kč</dd>
          </div>
        </dl>
        <div className="preview-files">
          <span>Přiznání k DPH</span>
          <span>Kontrolní hlášení</span>
        </div>
      </div>
    </figure>
  );
}
