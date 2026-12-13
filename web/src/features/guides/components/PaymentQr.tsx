import { useRef, useState, type FormEvent } from 'react';
import qrEncoder from 'pdfmake/src/qrEnc.js';
import { formatMoney } from '../../../shared/lib/money';
import { paymentSpayd } from '../../../shared/lib/spayd';

export function PaymentQr() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [result, setResult] = useState<{ summary: string; png: string } | null>(null);
  const [error, setError] = useState('');
  function clear() {
    setResult(null);
    setError('');
  }
  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clear();
    const fields = event.currentTarget.elements;
    const read = (id: string) => {
      const field = fields.namedItem(id);
      return field instanceof HTMLInputElement ? field.value.trim() : '';
    };
    const account = read('qr-account');
    const rawAmount = read('qr-amount');
    const variableSymbol = read('qr-symbol');
    const match = /^((?:\d{1,6}-)?\d{2,10})\s*\/\s*(\d{4})$/.exec(account);
    if (!match || /(?:^|-)0+$/.test(match[1]) || match[2] === '0000')
      return setError('Zadejte české číslo účtu včetně lomítka a čtyřmístného kódu banky.');
    const amount = rawAmount
      .replace(/(?<=\d)[ \u00a0\u202f](?=\d{3}(?:\D|$))/g, '')
      .replace(',', '.');
    if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0)
      return setError(
        'Zadejte částku od 0,01 do 9 999 999,99 Kč, nejvýše se dvěma desetinnými místy.',
      );
    if (!/^\d{0,10}$/.test(variableSymbol))
      return setError('Variabilní symbol může mít nejvýše deset číslic.');
    const qr = paymentSpayd({
      accountNumber: match[1],
      bankCode: match[2],
      amountCzk: Number(amount),
      variableSymbol,
    });
    const image = canvas.current;
    const context = image?.getContext('2d');
    if (!image || !context || !qr)
      return setError('QR kód se nepodařilo připravit. Zkontrolujte údaje a zkuste to znovu.');
    const { _width, _canvas } = qrEncoder.measure({ qr, fit: 640, padding: 4, eccLevel: 'M' });
    image.width = image.height = _width;
    for (const rect of _canvas) {
      context.fillStyle = rect.color;
      context.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    setResult({
      summary: [
        account,
        formatMoney(Number(amount), 'CZK', 'cs-CZ'),
        variableSymbol && `VS ${variableSymbol}`,
      ]
        .filter(Boolean)
        .join(' · '),
      png: image.toDataURL('image/png'),
    });
  }
  return (
    <section id="generator">
      <h2>Generátor QR platby na fakturu</h2>
      <p>
        Zadejte český účet příjemce a částku, která zbývá k úhradě. Kód se vytvoří v tomto
        prohlížeči.
      </p>
      <form onSubmit={generate} onInput={clear} autoComplete="off">
        <label>
          Číslo účtu včetně kódu banky
          <input id="qr-account" required placeholder="Číslo účtu / kód banky" />
        </label>
        <label>
          Částka v Kč
          <input id="qr-amount" required inputMode="decimal" placeholder="0,00" />
        </label>
        <label>
          Variabilní symbol (nepovinný)
          <input id="qr-symbol" inputMode="numeric" />
        </label>
        <button className="button primary" type="submit">
          Vytvořit QR kód
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <div hidden={!result}>
        <canvas ref={canvas} aria-label="QR kód pro bankovní převod" />
        {result && (
          <>
            <strong role="status">{result.summary}</strong>
            <p>
              Před odesláním faktury načtěte kód v bankovní aplikaci a zkontrolujte údaje bez
              potvrzení platby. Po změně částky nebo účtu nahraďte i obrázek ve faktuře.
            </p>
            <a className="button primary" download="qr-platba.png" href={result.png}>
              Stáhnout QR kód (PNG)
            </a>
          </>
        )}
      </div>
    </section>
  );
}
