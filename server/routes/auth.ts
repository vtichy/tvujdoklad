import { subscriptionAmount } from '../../core/src/subscription.ts';
import type { AccountRoute, Route, ServerContext } from '../app.ts';
import { json } from '../http.ts';
import { billingReady, billingTestMode, registrationReady, type ServerConfig } from '../config.ts';
import { mailReady } from '../mail.ts';
import { aiProvider, extractionReady } from '../extraction.ts';
import { passwordRoutes } from './auth/passwords.ts';
import { registrationRoutes } from './auth/registration.ts';
import { sessionRoutes } from './auth/sessions.ts';

export { extendSession, signedInAccount, type Account } from './auth/accounts.ts';

/** What the client may know about this installation. */
export const clientConfig = (config: ServerConfig) => ({
  name: 'Tvůj Doklad',
  registrationOpen: registrationReady(config, mailReady(config)),
  emailEnabled: mailReady(config),
  selfHosted: config.selfHosted,
  operatorName: config.operatorName,
  operatorIco: config.operatorIco,
  operatorDic: config.operatorDic ?? '',
  operatorAddress: config.operatorAddress,
  contactEmail: config.contactEmail,
  legalVersion: config.legalVersion,
  syncPriceCzk: config.monthlyPriceCzk,
  annualPriceCzk: config.annualPriceCzk,
  annualTotalCzk: subscriptionAmount(config, 'annual') / 100,
  monthlyTotalCzk: subscriptionAmount(config, 'monthly') / 100,
  sourceUrl: '/source.tar.gz',
  billingEnabled: billingReady(config),
  billingTestMode: billingTestMode(config),
  aiAvailable: extractionReady(config),
  aiProvider: aiProvider(config),
  aiMonthlyLimit: config.aiMonthlyLimit,
  storageQuotaBytes: config.quotaBytes,
});

export function authRoutes(context: ServerContext) {
  const { config } = context;
  const registration = registrationRoutes(context);
  const sessions = sessionRoutes(context);
  const passwords = passwordRoutes(context);

  const serviceConfig: Route = async (_request, response) =>
    json(response, 200, clientConfig(config));

  return {
    publicRoutes: {
      'GET /api/auth/config': serviceConfig,
      'POST /api/auth/register': registration.register,
      'POST /api/auth/request-verification': registration.requestVerification,
      'POST /api/auth/forgot-password': passwords.forgotPassword,
      'POST /api/auth/verify-email': registration.verifyEmail,
      'POST /api/auth/login': sessions.login,
      'POST /api/auth/reset-password': passwords.resetPassword,
      'POST /api/auth/logout': sessions.logout,
    } satisfies Record<string, Route>,
    accountRoutes: {
      'GET /api/auth/setup': sessions.setup,
      'GET /api/auth/me': sessions.me,
      'POST /api/auth/password': passwords.changePassword,
    } satisfies Record<string, AccountRoute>,
  };
}
