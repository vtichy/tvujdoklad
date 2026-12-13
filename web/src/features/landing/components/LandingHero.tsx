import { Icon } from '../../../shared/ui/Icon';
import { ProductPreview } from './ProductPreview';

export function LandingHero() {
  return (
    <section className="hero">
      <div className="hero-text">
        <h1>
          Faktury, DPH a daň z příjmů. <span>Zdarma a bez registrace.</span>
        </h1>
        <p className="hero-copy">
          Tvůj Doklad je fakturace pro živnostníky, plátce i neplátce DPH. Vystavíte v ní faktury,
          zapíšete přijaté doklady a připravíte podklady pro finanční úřad. Vaše data přitom
          zůstávají zašifrovaná u vás.
        </p>
        <div className="hero-actions">
          <a className="button primary large" href="/app">
            Začít bez registrace
            <Icon name="arrow" size={16} />
          </a>
          <a className="button large" href="#funkce">
            Co aplikace umí
          </a>
        </div>
      </div>
      <ProductPreview />
    </section>
  );
}
