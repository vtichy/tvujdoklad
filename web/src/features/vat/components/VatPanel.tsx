import { useEffect, useState } from 'react';
import type { AppProfile, LedgerData } from '@tvujdoklad/core/types';
import { prepareTaxExport } from '@tvujdoklad/core/exports';
import { useVatCalculation } from '../hooks/useVatCalculation';
import { useVatDocumentRates } from '../hooks/useVatDocumentRates';
import {
  selectedVatPeriod,
  taxExportFileName,
  type TaxExportKind,
  type VatDocumentKind,
  vatProblem,
} from '../model/vatReport';
import { ExchangeRates } from './ExchangeRates';
import { VatBreakdown } from './VatBreakdown';
import { VatPeriodControls } from './VatPeriodControls';
import { VatProblems } from './VatProblems';
import { VatSummary } from './VatSummary';
import { vaultSession } from '../../../shared/vault/session';
import { downloadText } from '../../../shared/vault/downloads';

export function VatPanel({
  data,
  profile,
  profileUnsaved,
  profileSaving,
  refreshLedger,
  onOpenProfile,
  onOpenInvoice,
  onMessage,
}: {
  data: LedgerData;
  profile: AppProfile;
  profileUnsaved: boolean;
  profileSaving: boolean;
  refreshLedger: () => Promise<void>;
  onOpenProfile: () => void;
  onOpenInvoice: (id: string) => void;
  onMessage: (message: string) => void;
}) {
  const [vatMonth, setVatMonth] = useState(new Date().getMonth() + 1);
  const [vatYear, setVatYear] = useState(new Date().getFullYear());
  const [vatQuarter, setVatQuarter] = useState(Math.floor((new Date().getMonth() + 3) / 3));
  const vatPeriod = selectedVatPeriod(profile.vatPeriod, vatYear, vatMonth, vatQuarter);
  const {
    result: vatResult,
    errors: vatErrors,
    loading: vatLoading,
    calculate: calculateVat,
  } = useVatCalculation(vatPeriod, data, profile);
  const [vatKind, setVatKind] = useState<VatDocumentKind>('all');
  const [vatSearch, setVatSearch] = useState('');
  const vatRates = useVatDocumentRates(vatResult);
  useEffect(() => {
    if (profileUnsaved || profileSaving) return;
    const timer = setTimeout(() => void calculateVat(), 250);
    return () => clearTimeout(timer);
  }, [profileUnsaved, profileSaving, calculateVat]);

  function handleRatesChange() {
    void refreshLedger();
    void calculateVat();
  }

  async function exportTax(kind: TaxExportKind) {
    if (profile.identityStatus === 'test') {
      onMessage('Před stažením daňových podkladů doplňte vlastní údaje v Profilu.');
      return;
    }
    if (!vatResult) return;
    try {
      const period = vatResult.period;
      const report = await prepareTaxExport(
        vaultSession,
        period,
        kind,
        kind === 'dph' ? vatResult.dphXml : kind === 'kh' ? vatResult.khXml : vatResult.shvXml,
      );
      downloadText(report.xml, taxExportFileName(kind, period), 'application/xml');
      onMessage(
        'Soubor je připravený a jeho kopie je v Historii změn. Načtěte ho do EPO, zkontrolujte a podejte.',
      );
    } catch (cause) {
      onMessage(
        cause instanceof Error && cause.message === 'STALE_VAT_EXPORT'
          ? 'Doklady se od výpočtu změnily. Spočítejte období znovu.'
          : 'Soubor se nepodařilo připravit. Spočítejte období znovu a zkuste to ještě jednou.',
      );
    }
  }

  const blocked = profileUnsaved || profileSaving;
  return (
    <section className="vat">
      <VatPeriodControls
        vatPeriod={profile.vatPeriod}
        year={vatYear}
        period={profile.vatPeriod === 'month' ? vatMonth : vatQuarter}
        loading={vatLoading}
        calculationBlocked={blocked}
        onYearChange={setVatYear}
        onPeriodChange={profile.vatPeriod === 'month' ? setVatMonth : setVatQuarter}
        onCalculate={() => void calculateVat()}
      />
      {profile.identityStatus === 'test' && (
        <aside className="notice vat-notice">
          <p>
            Výpočty používají smyšlené údaje. Před stažením daňových souborů doplňte vlastní profil.
          </p>
          <button className="btn" onClick={onOpenProfile}>
            Upravit moje údaje
          </button>
        </aside>
      )}
      {profileUnsaved && (
        <div className="notice warning vat-notice" role="status">
          <p>Profil má neuložené změny. Uložte je a výpočet spusťte potom.</p>
          <button type="button" className="btn" onClick={onOpenProfile}>
            Přejít na Profil
          </button>
        </div>
      )}
      {vatErrors.length > 0 && (
        <VatProblems
          problems={vatErrors.map((error) => vatProblem(error, data.invoices))}
          onOpenInvoice={onOpenInvoice}
        />
      )}
      {!vatResult && vatErrors.length === 0 && (
        <div className="empty-state vat-pending" role="status">
          {vatLoading ? (
            <strong>Počítám období…</strong>
          ) : (
            <>
              <strong>Období zatím není spočítané</strong>
              <p>
                {blocked
                  ? 'Výpočet se spustí po uložení Profilu.'
                  : 'Výpočet se spouští sám po výběru období. Znovu ho spustíte tlačítkem Vypočítat DPH a KH.'}
              </p>
            </>
          )}
        </div>
      )}
      {vatResult && <VatSummary result={vatResult} onExport={(kind) => void exportTax(kind)} />}
      <ExchangeRates period={vatPeriod} onChange={handleRatesChange} />
      {vatResult && (
        <VatBreakdown
          result={vatResult}
          rates={vatRates}
          kind={vatKind}
          search={vatSearch}
          onKindChange={setVatKind}
          onSearchChange={setVatSearch}
          onOpenInvoice={onOpenInvoice}
        />
      )}
    </section>
  );
}
