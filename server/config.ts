import { MAX_VAULT_BYTES } from '../core/src/limits.ts';

export interface ServerConfig {
  database: string;
  publicUrl: string;
  registrationOpen: boolean;
  selfHosted: boolean;
  secureCookies: boolean;
  /** The server is reachable only through a reverse proxy that appends the client address. */
  trustProxy: boolean;
  quotaBytes: number;
  monthlyPriceCzk: number;
  annualPriceCzk: number;
  vatRate: number;
  billingEnabled: boolean;
  mollieKey: string;
  operatorName: string;
  operatorIco: string;
  operatorDic?: string;
  operatorAddress: string;
  contactEmail: string;
  legalVersion: string;
  aiEnabled: boolean;
  aiTestEntitlements: boolean;
  /** OpenAI-compatible API root, without the /chat/completions suffix. */
  aiBaseUrl: string;
  aiKey: string;
  aiModel: string;
  aiMonthlyLimit: number;
  mailKey: string;
  mailProject: string;
  mailFrom: string;
  /** The Umami origin the client was built with. */
  analyticsUrl: string;
  /** The separate Umami website that receives crawler visits; empty turns reporting off. */
  crawlerWebsiteId: string;
}
/** Scaleway Generative APIs serve the project that already sends account mail. */
function scalewayAiBaseUrl() {
  const project = process.env.SCW_DEFAULT_PROJECT_ID;
  return project ? `https://api.scaleway.ai/${encodeURIComponent(project)}/v1` : '';
}
export const defaultConfig = (): ServerConfig => ({
  mailKey: process.env.SCW_SECRET_KEY ?? '',
  mailProject: process.env.SCW_DEFAULT_PROJECT_ID ?? '',
  mailFrom: process.env.TVUJDOKLAD_MAIL_FROM ?? '',
  database: process.env.TVUJDOKLAD_DATABASE ?? 'data/tvujdoklad.sqlite',
  publicUrl: process.env.TVUJDOKLAD_PUBLIC_URL ?? 'http://localhost:8088',
  registrationOpen: process.env.TVUJDOKLAD_REGISTRATION_OPEN === 'true',
  selfHosted: process.env.TVUJDOKLAD_SELF_HOSTED === 'true',
  secureCookies: process.env.TVUJDOKLAD_COOKIE_SECURE !== 'false',
  trustProxy: process.env.TVUJDOKLAD_TRUST_PROXY === 'true',
  quotaBytes: MAX_VAULT_BYTES,
  monthlyPriceCzk: Number(process.env.TVUJDOKLAD_SYNC_PRICE_CZK ?? 59),
  annualPriceCzk: Number(process.env.TVUJDOKLAD_ANNUAL_PRICE_CZK ?? 499),
  vatRate: Number(process.env.TVUJDOKLAD_VAT_RATE ?? 21),
  billingEnabled: process.env.TVUJDOKLAD_BILLING_ENABLED === 'true',
  mollieKey: process.env.MOLLIE_API_KEY ?? '',
  operatorName: process.env.TVUJDOKLAD_OPERATOR_NAME ?? '',
  operatorIco: process.env.TVUJDOKLAD_OPERATOR_ICO ?? '',
  operatorDic: process.env.TVUJDOKLAD_OPERATOR_DIC ?? '',
  operatorAddress: process.env.TVUJDOKLAD_OPERATOR_ADDRESS ?? '',
  contactEmail: process.env.TVUJDOKLAD_CONTACT_EMAIL ?? '',
  legalVersion: '2026-12-12',
  aiEnabled: process.env.TVUJDOKLAD_AI_ENABLED === 'true',
  aiTestEntitlements: process.env.TVUJDOKLAD_AI_TEST_ENTITLEMENTS === 'true',
  aiBaseUrl: (process.env.TVUJDOKLAD_AI_BASE_URL || scalewayAiBaseUrl()).replace(/\/+$/, ''),
  aiKey: process.env.TVUJDOKLAD_AI_API_KEY || process.env.SCW_SECRET_KEY || '',
  aiModel: process.env.TVUJDOKLAD_AI_MODEL ?? '',
  aiMonthlyLimit: Number(process.env.TVUJDOKLAD_AI_MONTHLY_LIMIT ?? 300),
  analyticsUrl: process.env.VITE_UMAMI_URL ?? '',
  crawlerWebsiteId: process.env.TVUJDOKLAD_UMAMI_CRAWLER_WEBSITE_ID ?? '',
});
export function operatorReady(config: ServerConfig) {
  return [
    config.operatorName,
    config.operatorIco,
    config.operatorAddress,
    config.contactEmail,
  ].every((value) => value.trim());
}
/** Without mail an independent installation trusts whoever its operator lets register. */
export function registrationReady(config: ServerConfig, mailReady: boolean) {
  return config.registrationOpen && (config.selfHosted || (mailReady && operatorReady(config)));
}
export function billingReady(config: ServerConfig) {
  return (
    config.billingEnabled &&
    operatorReady(config) &&
    /^(test|live)_/.test(config.mollieKey) &&
    new URL(config.publicUrl).protocol === 'https:' &&
    Number.isInteger(config.monthlyPriceCzk) &&
    config.monthlyPriceCzk > 0 &&
    config.monthlyPriceCzk <= 10000 &&
    Number.isInteger(config.annualPriceCzk) &&
    config.annualPriceCzk > 0 &&
    config.annualPriceCzk <= 100000 &&
    [0, 21].includes(config.vatRate)
  );
}

export function billingTestMode(config: ServerConfig) {
  return config.mollieKey.startsWith('test_');
}
