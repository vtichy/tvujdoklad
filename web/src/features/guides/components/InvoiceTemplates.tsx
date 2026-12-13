import { Icon } from '../../../shared/ui/Icon';
import { invoiceTemplates, templateFormats } from '../model/guides';

export function InvoiceTemplates() {
  return (
    <section id="sablony">
      <h2>Stáhnout šablonu faktury</h2>
      <p>{templateFormats}</p>
      <div className="invoice-templates">
        {invoiceTemplates.map(({ title, path }) => (
          <div key={path}>
            <h3>{title}</h3>
            {(['docx', 'pdf'] as const).map((format) => (
              <a
                className="guide-download"
                key={format}
                download
                href={path + '.' + format}
                aria-label={`Stáhnout šablonu (${title}, ${format.toUpperCase()})`}
              >
                <img
                  width="55"
                  height="78"
                  alt=""
                  src={path + (format === 'pdf' ? '-pdf' : '') + '.webp'}
                />
                <span>{format === 'pdf' ? 'Vyplnitelné PDF' : 'Word (DOCX)'}</span>
                <Icon name="download" />
              </a>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
