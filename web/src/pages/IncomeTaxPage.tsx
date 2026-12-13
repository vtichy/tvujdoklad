import { IncomeTaxPanel } from '../features/income-tax';

export function IncomeTaxPage({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  return <IncomeTaxPanel onDirtyChange={onDirtyChange} />;
}
