import catalog from './nace-catalog.json' with { type: 'json' };

export function incomeTaxActivities() {
  return catalog.activities;
}
export function isIncomeTaxActivity(code: string) {
  return catalog.activities.some((activity) => activity.code === code);
}
