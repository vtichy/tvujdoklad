import { otherIncomeKinds, type OtherIncome } from '@tvujdoklad/core/income-tax';

export function OtherIncomeFields({
  value,
  onChange,
}: {
  value: OtherIncome[];
  onChange: (value: OtherIncome[]) => void;
}) {
  const update = (id: string, change: Partial<OtherIncome>) =>
    onChange(value.map((row) => (row.id === id ? { ...row, ...change } : row)));
  return (
    <details className="disclosure income-tax-disclosure" open={value.length > 0 || undefined}>
      <summary>Ostatní příjmy · § 10</summary>
      {value.map((row, index) => (
        <fieldset key={row.id} className="income-tax-other">
          <legend>Druh příjmu {index + 1}</legend>
          <div className="income-tax-grid">
            <label>
              Druh
              <select
                value={row.kind}
                onChange={(event) =>
                  update(row.id, { kind: event.target.value as OtherIncome['kind'] })
                }
              >
                {Object.entries(otherIncomeKinds).map(([kind, label]) => (
                  <option key={kind} value={kind}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Popis druhu příjmu
              <input
                maxLength={50}
                value={row.description}
                onChange={(event) => update(row.id, { description: event.target.value })}
              />
            </label>
            {(['income', 'expenses'] as const).map((field) => (
              <label key={field}>
                {field === 'income' ? 'Příjmy' : 'Prokazatelné výdaje'}
                <input
                  type="number"
                  min="0"
                  max="999999999"
                  step="0.01"
                  value={row[field]}
                  onChange={(event) => update(row.id, { [field]: Number(event.target.value) })}
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => onChange(value.filter((item) => item.id !== row.id))}
          >
            Odstranit druh příjmu {index + 1}
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        className="btn"
        onClick={() =>
          onChange([
            ...value,
            { id: crypto.randomUUID(), kind: 'A', description: '', income: 0, expenses: 0 },
          ])
        }
      >
        Přidat druh příjmu
      </button>
    </details>
  );
}
