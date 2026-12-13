import type { DockConfig } from '../api/client';

const hasPrices = (config: DockConfig) =>
  [config.syncPriceCzk, config.annualPriceCzk, config.monthlyTotalCzk, config.annualTotalCzk].every(
    Number.isFinite,
  );

/** The subscription price beside an offer of the cloud. */
export function CloudPrice({ config }: { config: DockConfig | null }) {
  if (!config) return null;
  if (!hasPrices(config)) return <>Cenu předplatného uvidíte před objednávkou.</>;
  return (
    <>
      Předplatné stojí{' '}
      <strong>
        {config.syncPriceCzk.toLocaleString('cs-CZ')} Kč měsíčně nebo{' '}
        {config.annualPriceCzk.toLocaleString('cs-CZ')} Kč ročně bez DPH
      </strong>{' '}
      ({config.monthlyTotalCzk.toLocaleString('cs-CZ')} Kč měsíčně nebo{' '}
      {config.annualTotalCzk.toLocaleString('cs-CZ')} Kč ročně včetně DPH).
    </>
  );
}
