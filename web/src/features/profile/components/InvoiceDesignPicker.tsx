import type { InvoiceDesign } from '@tvujdoklad/core/types';
import {
  invoiceDesign,
  invoiceDesigns,
  invoicePreviewInk,
} from '../../../shared/lib/invoiceDesigns';

export function InvoiceDesignPicker({
  value,
  onChange,
}: {
  value: InvoiceDesign | undefined;
  onChange: (design: InvoiceDesign) => void;
}) {
  const selected = invoiceDesign(value);
  return (
    <fieldset className="profile-section invoice-design-picker">
      <legend>Vzhled faktur</legend>
      <p className="profile-section-description">
        Použije se pro PDF všech vydaných faktur a dobropisů, i dříve vystavených.
      </p>
      <div className="invoice-design-options">
        {invoiceDesigns.map((design) => (
          <label className="invoice-design-option" key={design.id}>
            <input
              type="radio"
              name="invoice-design"
              value={design.id}
              checked={selected.id === design.id}
              onChange={() => onChange(design.id)}
            />
            <svg viewBox="0 0 120 150" aria-hidden="true">
              <rect width="120" height="150" fill="white" />
              {['modern', 'bold'].includes(design.id) && (
                <rect x="10" y="10" width="100" height="24" fill={design.accent} />
              )}
              <path
                d={design.id === 'elegant' ? 'M40 18h40 M48 25h24' : 'M16 18h32 M78 18h26'}
                stroke={['modern', 'bold'].includes(design.id) ? 'white' : design.accent}
                strokeWidth={design.id === 'bold' ? 4 : 2}
              />
              <path
                d="M16 43h32 M16 49h25 M16 55h30 M70 43h34 M70 49h25 M70 55h30"
                stroke={invoicePreviewInk.text}
                strokeWidth="2"
              />
              <rect x="16" y="65" width="88" height="12" fill={design.tint} />
              <path
                d={
                  design.id === 'compact'
                    ? 'M16 82h88 M16 87h88 M16 92h88 M16 97h88 M16 102h88'
                    : 'M16 84h88 M16 94h88 M16 104h88'
                }
                stroke={invoicePreviewInk.rule}
              />
              {design.id === 'classic' && (
                <path
                  d="M16 65v39 M65 65v39 M86 65v39 M104 65v39"
                  stroke={invoicePreviewInk.rule}
                />
              )}
              <path d="M70 120h34 M80 128h24" stroke={design.accent} strokeWidth="3" />
            </svg>
            <strong>{design.name}</strong>
            <span>{design.description}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
