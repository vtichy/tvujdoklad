const accessDraftKey = 'tvujdoklad.account-access';

/** The non-secret part of the account form, kept in this tab while the owner waits for an email code. */
export interface AccessDraft {
  email?: string;
  mode?: string;
  resendAt?: number;
}

export function loadAccessDraft(): AccessDraft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(accessDraftKey) ?? '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

export function saveAccessDraft({ email, mode, resendAt }: Required<AccessDraft>) {
  try {
    sessionStorage.setItem(accessDraftKey, JSON.stringify({ email, mode, resendAt }));
  } catch {
    /* The non-secret form draft is optional when browser storage is blocked. */
  }
}

export function clearAccessDraft() {
  sessionStorage.removeItem(accessDraftKey);
}
