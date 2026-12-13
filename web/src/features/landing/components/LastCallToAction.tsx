import { Icon } from '../../../shared/ui/Icon';

export function LastCallToAction() {
  return (
    <section className="last-cta">
      <h2>Zkuste si vystavit první fakturu</h2>
      <p>Registrace není potřeba. Stačí aplikaci otevřít a můžete začít.</p>
      <a className="button primary large" href="/app">
        Začít bez registrace
        <Icon name="arrow" size={16} />
      </a>
    </section>
  );
}
