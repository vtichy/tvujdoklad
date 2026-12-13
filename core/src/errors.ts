export class LedgerError extends Error {
  readonly code: string;
  readonly documentNumber?: string;
  readonly paymentDate?: string;
  constructor(code: string, documentNumber?: string, paymentDate?: string) {
    super(code);
    this.code = code;
    this.documentNumber = documentNumber;
    this.paymentDate = paymentDate;
  }
}

export function fail(code: string, documentNumber?: string, paymentDate?: string): never {
  throw new LedgerError(code, documentNumber, paymentDate);
}
