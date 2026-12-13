import type { IncomeTaxDraft } from './income-tax.ts';
import type { AppProfile, Contact, LedgerInvoice, LedgerPayment, TaxExport } from './types.ts';
import type { LocalAttachment, LocalLedger } from './model.ts';

const trackedSections = {
  profile: 'record',
  incomeTaxDrafts: 'record',
  contacts: 'collection',
  invoices: 'collection',
  payments: 'collection',
  attachments: 'collection',
  exchangeRates: 'record',
  exports: 'collection',
} satisfies Record<
  Exclude<keyof LocalLedger, 'version' | 'history' | 'operationReceipts'>,
  'record' | 'collection'
>;
export type HistorySection = keyof typeof trackedSections;
export const historySections = Object.keys(trackedSections) as HistorySection[];
type HistoryValue =
  | Record<string, IncomeTaxDraft>
  | AppProfile
  | Contact
  | LedgerInvoice
  | LedgerPayment
  | LocalAttachment
  | TaxExport
  | Record<string, string>;
export interface DataChange {
  section: HistorySection;
  id: string | null;
  before: HistoryValue | null;
  after: HistoryValue | null;
  beforeIndex: number | null;
  afterIndex: number | null;
}
export interface HistoryEntry {
  id: string;
  at: string;
  changes: DataChange[];
  restoredTo: string | null;
}
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a, (key, value) => (key === 'localRevision' ? undefined : value)) ===
  JSON.stringify(b, (key, value) => (key === 'localRevision' ? undefined : value));

/** A collection's records by id; profile, rates and tax drafts are one record without id. */
const records = (value: LocalLedger[HistorySection]) =>
  Array.isArray(value)
    ? value.map((item, index) => ({ id: item.id as string | null, index, value: item }))
    : [{ id: null, index: null, value }];

/** Records as JSON text, taken before an operation changes the ledger in place. */
export function historySnapshot(data: LocalLedger) {
  return historySections.map((section) =>
    records(data[section]).map((item) => ({ ...item, value: JSON.stringify(item.value) })),
  );
}

/** Record committed data differences once, regardless of the operation that produced them. */
export function recordChanges(
  before: ReturnType<typeof historySnapshot>,
  after: LocalLedger,
  restoredTo?: string,
) {
  const changes: DataChange[] = [];
  historySections.forEach((section, position) => {
    const old = new Map(before[position].map((item) => [item.id, item]));
    const current = new Map(records(after[section]).map((item) => [item.id, item]));
    for (const id of new Set([...old.keys(), ...current.keys()])) {
      const a = old.get(id),
        b = current.get(id);
      // Equal text settles nearly every record without parsing it.
      if (a?.value === JSON.stringify(b?.value)) continue;
      const previous = a ? (JSON.parse(a.value) as HistoryValue) : null;
      if (same(previous, b?.value ?? null)) continue;
      changes.push({
        section,
        id,
        before: previous,
        beforeIndex: a?.index ?? null,
        after: b ? (structuredClone(b.value) as HistoryValue) : null,
        afterIndex: b?.index ?? null,
      });
    }
  });
  if (!changes.length && !restoredTo) return;
  after.history.push({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    changes,
    restoredTo: restoredTo ?? null,
  });
}

/** Rewind complete transactions, preserving the journal; the restoration is a new transaction. */
export function restoreState(data: LocalLedger, id: string) {
  const index = id === 'initial' ? -1 : data.history.findIndex((entry) => entry.id === id);
  if (id !== 'initial' && index < 0) throw new Error('HISTORY_VERSION_NOT_FOUND');
  for (const entry of data.history.slice(index + 1).reverse()) {
    for (const section of historySections) {
      const changes = entry.changes.filter((change) => change.section === section);
      if (!changes.length) continue;
      const value = data[section];
      if (Array.isArray(value)) {
        const changed = new Set(changes.map((change) => change.id));
        const restored: { id: string }[] = value.filter((item) => !changed.has(item.id));
        for (const change of changes
          .filter((change) => change.before !== null)
          .sort((a, b) => a.beforeIndex! - b.beforeIndex!))
          restored.splice(change.beforeIndex!, 0, structuredClone(change.before) as { id: string });
        Object.assign(data, { [section]: restored });
      } else Object.assign(data, { [section]: structuredClone(changes[0].before) });
    }
  }
  // A restored record must reject edits based on its former revision in another open editor.
  for (const draft of Object.values(data.incomeTaxDrafts))
    draft.localRevision = crypto.randomUUID();
  data.profile.localRevision = crypto.randomUUID();
  for (const item of [...data.contacts, ...data.invoices]) item.localRevision = crypto.randomUUID();
}

/** History owns deleted originals too; archives and sync must retain these encrypted objects. */
export function archiveAttachments(data: LocalLedger): LocalAttachment[] {
  const items = new Map(data.attachments.map((item) => [item.id, item]));
  for (const entry of data.history)
    for (const change of entry.changes) {
      if (change.section !== 'attachments') continue;
      for (const value of [change.before, change.after]) {
        if (!value) continue;
        const item = value as LocalAttachment;
        const existing = items.get(item.id);
        if (existing && existing.sha256 !== item.sha256)
          throw new Error('HISTORY_ATTACHMENT_CONFLICT');
        items.set(item.id, item);
      }
    }
  return [...items.values()];
}
