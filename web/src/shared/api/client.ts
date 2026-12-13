import { messageForCode } from './messages';
export class DockApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export async function dockApi<T = Record<string, unknown>>(
  path: string,
  body?: unknown,
  method?: string,
  accountId?: string,
  assertCurrent?: () => void,
): Promise<T> {
  assertCurrent?.();
  const response = await fetch(`/api/${path}`, {
    signal: AbortSignal.timeout(30_000),
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(accountId ? { 'X-Tvujdoklad-Account': accountId } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assertCurrent?.();
  if (!response.ok) {
    const error = await response.json().catch(() => ({ code: 'REQUEST_FAILED' }));
    assertCurrent?.();
    if (response.status === 401 && accountId && assertCurrent)
      window.dispatchEvent(new Event('dock:account-expired'));
    throw new DockApiError(
      messageForCode(
        error.code,
        'Akci se nepodařilo dokončit. Zkontrolujte zadané údaje a zkuste to znovu.',
      ),
      response.status,
      error.code,
    );
  }
  const result = await response.json();
  assertCurrent?.();
  return result;
}

export interface DockConfig {
  name: string;
  registrationOpen: boolean;
  /** False on an installation without mail: no verification or reset codes. */
  emailEnabled?: boolean;
  selfHosted: boolean;
  operatorName: string;
  operatorIco: string;
  operatorDic?: string;
  operatorAddress: string;
  contactEmail: string;
  legalVersion: string;
  syncPriceCzk: number;
  monthlyTotalCzk: number;
  annualPriceCzk: number;
  annualTotalCzk: number;
  sourceUrl: string;
  billingEnabled: boolean;
  billingTestMode?: boolean;
  aiAvailable: boolean;
  /** Who receives documents selected for AI import: a company name or the endpoint host. */
  aiProvider?: string;
  aiMonthlyLimit: number;
}

export interface CloudAccess {
  billingTestMode?: boolean;
  paidUntil: string | null;
  storageEnabled: boolean;
  aiAvailable: boolean;
  aiProvider?: string;
}
export interface CloudStatus extends CloudAccess {
  subscription: {
    status: string;
    verified?: boolean;
    nextPaymentDate: string | null;
    priceCzk: number;
    plan: 'monthly' | 'annual';
  } | null;
  aiQuota: { month: string; used: number; limit: number };
  usedBytes: number;
  quotaBytes: number;
}
