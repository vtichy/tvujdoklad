import type { DockConfig } from '../../../shared/api/client';
import { CheckField } from '../../../shared/ui/FormFields';
import {
  hasPlanTotals,
  orderOutcomeText,
  planPrice,
  type BillingOrder,
  type BillingPlan,
} from '../model/billing';

const plans: BillingPlan[] = ['monthly', 'annual'];

interface PlanOrderProps {
  config: DockConfig | null;
  order: BillingOrder | null;
  plan: BillingPlan;
  accepted: boolean;
  busy: boolean;
  onPlanChange: (plan: BillingPlan) => void;
  onAcceptedChange: (accepted: boolean) => void;
  onCheckout: () => void;
}

/** Plan selection, price and terms before leaving for the payment provider. */
export function PlanOrder({
  config,
  order,
  plan,
  accepted,
  busy,
  onPlanChange,
  onAcceptedChange,
  onCheckout,
}: PlanOrderProps) {
  return (
    <>
      {order && (
        <p className="notice" role="status">
          {orderOutcomeText(order.status)}
        </p>
      )}
      <fieldset className="cloud-plans">
        <legend>Období předplatného</legend>
        {plans.map((period) => (
          <label key={period} className="cloud-plan-option">
            <input
              type="radio"
              name="cloud-plan"
              value={period}
              checked={plan === period}
              onChange={() => onPlanChange(period)}
            />
            <span className="cloud-plan-name">{period === 'monthly' ? 'Měsíčně' : 'Ročně'}</span>
            {config && Number.isFinite(planPrice(config, period).withoutVat) && (
              <strong>
                {planPrice(config, period).withoutVat.toLocaleString('cs-CZ')} Kč bez DPH
                <small>
                  {planPrice(config, period).withVat.toLocaleString('cs-CZ')} Kč včetně DPH
                </small>
              </strong>
            )}
          </label>
        ))}
      </fieldset>
      {config && hasPlanTotals(config) && (
        <div className="cloud-price">
          <span>K platbě</span>
          <strong>
            {planPrice(config, plan).withVat.toLocaleString('cs-CZ')} Kč{' '}
            <small>včetně DPH / {plan === 'annual' ? 'rok' : 'měsíc'}</small>
          </strong>
          <p>
            Předplatné se automaticky obnovuje. Obnovení můžete kdykoli zrušit na obrazovce Účet.
          </p>
        </div>
      )}
      {config?.billingTestMode && (
        <p className="cloud-plan-note">
          Platby běží ve zkušebním režimu. Z karty se nic nestrhne a objednávka slouží jen k
          vyzkoušení.
        </p>
      )}
      {config?.aiAvailable && (
        <p className="cloud-plan-note">
          Předplatné zahrnuje také AI import dokladů z PDF a fotografií.
        </p>
      )}
      <CheckField checked={accepted} onChange={onAcceptedChange}>
        Předplatné objednávám jako podnikatel s IČO, s povinností platby, a přijímám{' '}
        <a href="/terms" target="_blank" rel="noreferrer">
          podmínky služby
        </a>
        .
      </CheckField>
      <button
        className="button primary large"
        disabled={busy || !accepted || !config?.billingEnabled || !hasPlanTotals(config)}
        onClick={onCheckout}
      >
        {config?.billingEnabled ? 'Objednat a zaplatit' : 'Předplatné teď nelze objednat'}
      </button>
    </>
  );
}
