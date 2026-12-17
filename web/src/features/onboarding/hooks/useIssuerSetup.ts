import { useRef, useState } from 'react';
import { TRADE_REGISTER_ENTRY } from '@tvujdoklad/core/types';
import { apiLookupAresPersonName, type AresCompany } from '../../../shared/api/ares';
import { apiLookupIssuerVat, type IssuerVatStatus } from '../../../shared/api/vatRegistry';
import { aresIssuerFields } from '../../../shared/lib/aresIssuer';
import {
  draftWithRegistryVat,
  emptyIssuerDraft,
  issuerProblems,
  type IssuerDraft,
  type IssuerProblems,
} from '../model/setup';

export type LookupState = 'idle' | 'loading' | 'filled';

/** The first-run issuer form: the typed draft, the registry record chosen and what blocks saving. */
export function useIssuerSetup() {
  const [draft, setDraft] = useState<IssuerDraft>(emptyIssuerDraft);
  const [lookup, setLookup] = useState<LookupState>('idle');
  /** What the VAT registry said about the subject last filled from ARES. */
  const [registryVat, setRegistryVat] = useState<IssuerVatStatus | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const lookupSequence = useRef(0);

  const edit = (patch: Partial<IssuerDraft>) => setDraft((current) => ({ ...current, ...patch }));

  const fillFromAres = async (company: AresCompany) => {
    const sequence = ++lookupSequence.current;
    setLookup('loading');
    const [registeredName, vat] = await Promise.all([
      apiLookupAresPersonName(company.ico),
      apiLookupIssuerVat(company.dic),
    ]);
    // A slower answer for an earlier choice must not overwrite the current one.
    if (sequence !== lookupSequence.current) return;
    setDraft((current) =>
      draftWithRegistryVat(
        {
          ...current,
          ...aresIssuerFields(company, registeredName),
          // The name comes from the trade register, so the person is entered there.
          registerEntry: registeredName ? TRADE_REGISTER_ENTRY : current.registerEntry,
        },
        vat,
      ),
    );
    setRegistryVat(vat);
    setLookup('filled');
    setExpanded(true);
  };

  const problems: IssuerProblems = submitted ? issuerProblems(draft) : {};

  /** Marks the form as submitted and tells whether it can be saved. */
  const validate = () => {
    setSubmitted(true);
    setExpanded(true);
    return Object.keys(issuerProblems(draft)).length === 0 && confirmed;
  };

  return {
    draft,
    edit,
    lookup,
    registryVat,
    fillFromAres,
    expanded,
    expand: () => setExpanded(true),
    confirmed,
    setConfirmed,
    confirmationMissing: submitted && !confirmed,
    problems,
    validate,
  };
}

export type IssuerSetup = ReturnType<typeof useIssuerSetup>;
