import { landingFeatures } from '../model/landingFeatures';

export function FeatureSection({ aiAvailable }: { aiAvailable: boolean }) {
  return (
    <section className="features">
      <h2 id="funkce">Co v aplikaci uděláte</h2>
      <ol className="feature-list">
        {landingFeatures(aiAvailable).map((feature) => (
          <li key={feature.title}>
            <span className="feature-cadence">{feature.cadence}</span>
            <h3>{feature.title}</h3>
            <p>
              {feature.description}{' '}
              {feature.scopeUrl && <a href={feature.scopeUrl}>Co aplikace pokrývá</a>}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
