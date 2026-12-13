import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { incomeTaxXml, prepareIncomeTaxExport } from '@tvujdoklad/core/income-tax-xml';
import {
  calculateIncomeTax,
  emptyIncomeTaxDraft,
  incomeTaxReceipts,
  type IncomeTaxDraft,
} from '@tvujdoklad/core/income-tax';
import type { LocalLedger } from '@tvujdoklad/core/model';
import { localMessage } from '../../../shared/api/messages';
import { apiSaveIncomeTaxDraft } from '../../../shared/ledger/store';
import { downloadText } from '../../../shared/vault/downloads';
import {
  EditorContext,
  registerEditorSave,
  registerTaxCapture,
} from '../../../shared/vault/editor-recovery';
import { vaultSession } from '../../../shared/vault/session';
import { reviewStep, tryCalculateIncomeTax } from '../model/incomeTaxSteps';

/** The income tax draft of the wizard: loading, editing, saving and the export. */
export function useIncomeTaxDraft(onDirtyChange?: (dirty: boolean) => void) {
  const recovered = useContext(EditorContext)?.incomeTax;
  const [ledger, setLedger] = useState<LocalLedger | null>(null);
  const [draft, setDraft] = useState<IncomeTaxDraft>(() => recovered ?? emptyIncomeTaxDraft());
  const [step, setStep] = useState(0);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(Boolean(recovered));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  const dirtyRef = useRef(Boolean(recovered));
  const editVersion = useRef(0);
  const readSequence = useRef(0);
  const saving = useRef(false);
  const [refreshing, setRefreshing] = useState(true);
  const [snapshotReady, setSnapshotReady] = useState(false);
  useEffect(() => {
    heading.current?.focus();
    heading.current?.scrollIntoView?.({ block: 'start' });
  }, [step]);
  useEffect(() => {
    mounted.current = true;
    const refresh = (event?: Event) => {
      // Saving reads its committed snapshot; preserving before lock must not start another read.
      if (saving.current && event?.type === 'dock:changed') return;
      const sequence = ++readSequence.current;
      setReviewed(false);
      setRefreshing(true);
      setSnapshotReady(false);
      void vaultSession
        .read()
        .then((data) => {
          if (!mounted.current || sequence !== readSequence.current) return;
          setLedger(data);
          setSnapshotReady(true);
          if (!dirtyRef.current) setDraft(data.incomeTaxDrafts[2026] ?? emptyIncomeTaxDraft());
          setError('');
        })
        .catch((cause) => {
          if (mounted.current && sequence === readSequence.current) setError(localMessage(cause));
        })
        .finally(() => {
          if (mounted.current && sequence === readSequence.current) setRefreshing(false);
        });
    };
    refresh();
    window.addEventListener('dock:refresh', refresh);
    window.addEventListener('dock:changed', refresh);
    return () => {
      mounted.current = false;
      window.removeEventListener('dock:refresh', refresh);
      window.removeEventListener('dock:changed', refresh);
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const prevent = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [dirty]);
  useEffect(() => {
    onDirtyChange?.(dirty || busy || refreshing);
    return () => onDirtyChange?.(false);
  }, [dirty, busy, refreshing, onDirtyChange]);
  useEffect(() => registerTaxCapture(() => (dirty ? draft : null)), [dirty, draft]);
  useEffect(() => {
    if (!dirty) return;
    return registerEditorSave(async () => {
      const version = editVersion.current;
      saving.current = true;
      try {
        const saved = await apiSaveIncomeTaxDraft(draft);
        if (!mounted.current) return;
        // Closing can fail after this commit; retain its revision without losing later edits.
        setDraft((current) =>
          current === draft ? saved : { ...current, localRevision: saved.localRevision },
        );
        if (version === editVersion.current) {
          dirtyRef.current = false;
          setDirty(false);
        } else throw new Error('LOCAL_WRITE_CONFLICT');
      } finally {
        saving.current = false;
      }
    });
  }, [draft, dirty]);

  const patch = (change: Partial<IncomeTaxDraft>) => {
    editVersion.current++;
    setDraft((value) => ({ ...value, ...change }));
    setReviewed(false);
    dirtyRef.current = true;
    setDirty(true);
    setNotice('');
    setError('');
  };

  async function save() {
    saving.current = true;
    let saved: IncomeTaxDraft;
    try {
      saved = await apiSaveIncomeTaxDraft(draft);
    } finally {
      saving.current = false;
    }
    if (!mounted.current) return saved;
    const sequence = ++readSequence.current;
    setDraft(saved);
    dirtyRef.current = false;
    setDirty(false);
    setReviewed(false);
    const current = await vaultSession.read();
    if (mounted.current && sequence === readSequence.current) {
      setLedger(current);
      setSnapshotReady(true);
      setDraft(current.incomeTaxDrafts[draft.year] ?? saved);
      setRefreshing(false);
    }
    return saved;
  }

  async function act(action: () => Promise<void>) {
    setBusy(true);
    setReviewed(false);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (error) {
      if (mounted.current) setError(localMessage(error));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function handleNext(event: FormEvent) {
    event.preventDefault();
    if (step === reviewStep) return;
    await act(async () => {
      if (!ledger) return;
      calculateIncomeTax(ledger, draft);
      await save();
      if (mounted.current) setStep(step + 1);
    });
  }

  function handleBack() {
    setStep(step - 1);
    setError('');
  }

  function handleSaveDraft() {
    void act(async () => {
      await save();
      if (mounted.current) setNotice('Rozpracované přiznání je uložené v evidenci.');
    });
  }

  function handleExport() {
    if (!ledger) return;
    void act(async () => {
      const xml = incomeTaxXml(ledger, draft);
      const report = await prepareIncomeTaxExport(vaultSession, draft, xml);
      const current = await vaultSession.read();
      setLedger(current);
      setDraft(current.incomeTaxDrafts[draft.year]);
      setDirty(false);
      downloadText(report.xml, `priznani-dan-z-prijmu-${draft.year}.xml`, 'application/xml');
      setNotice(
        'Soubor je připravený a jeho kopie je v Historii změn. Načtěte ho do MOJE daně, doplňte přílohy, zkontrolujte ho a podejte.',
      );
    });
  }

  const calculation = ledger ? tryCalculateIncomeTax(ledger, draft) : null;
  return {
    ledger,
    draft,
    step,
    reviewed,
    busy,
    dirty,
    error,
    notice,
    refreshing,
    snapshotReady,
    heading,
    result: calculation?.result ?? null,
    calculationError:
      calculation && calculation.result === null ? localMessage(calculation.failure) : '',
    receipts: ledger ? incomeTaxReceipts(ledger, draft.year) : null,
    patch,
    setReviewed,
    handleNext,
    handleBack,
    handleSaveDraft,
    handleExport,
  };
}
