import type { VatProblem } from '../model/vatReport';

/** What stops the calculation, each with a way to the document that needs fixing. */
export function VatProblems({
  problems,
  onOpenInvoice,
}: {
  problems: VatProblem[];
  onOpenInvoice: (id: string) => void;
}) {
  return (
    <section className="vat-problems" role="alert" aria-label="Co je potřeba opravit">
      <h3>Výpočet se zastavil. Opravte prosím:</h3>
      <ul>
        {problems.map(({ text, document }) => (
          <li key={`${document?.id ?? ''}${text}`}>
            <p>
              {document && <strong>{document.number}: </strong>}
              {text}
            </p>
            {document && (
              <button type="button" className="btn" onClick={() => onOpenInvoice(document.id)}>
                Otevřít doklad
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
