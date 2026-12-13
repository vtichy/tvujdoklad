import { LandingNav } from '../features/landing';

export function NotFoundPage() {
  return (
    <div className="docs">
      <LandingNav />
      <div className="docs-layout">
        <article className="legal-page">
          <h1>Stránka nenalezena</h1>
          <p>
            Tato adresa na webu Tvůj Doklad neexistuje. Pokračujte na <a href="/">úvodní stránku</a>
            , do <a href="/docs">nápovědy</a>, nebo rovnou <a href="/app">otevřete aplikaci</a>.
          </p>
        </article>
      </div>
    </div>
  );
}
