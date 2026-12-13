export function OwnershipSection({ sourceUrl }: { sourceUrl: string }) {
  return (
    <section className="ownership">
      <div>
        <h2>Doklady čtete jen vy</h2>
        <p>
          Bez účtu zůstává evidence jen ve vašem prohlížeči. Když si zapnete cloud, doklady se
          zašifrují ještě u vás a provozovatel k nim nedostává klíč. Všechno si navíc můžete kdykoli
          stáhnout v jednom šifrovaném archivu.
        </p>
        <a href="/privacy#sifrovani">Jak jsou data chráněná</a>
      </div>
      <div>
        <h2>Otevřený zdrojový kód</h2>
        <p>
          Kód aplikace je veřejný, takže si kdokoli může prohlédnout, jak s daty pracuje. A kdybyste
          předplatné zrušili, ke svým dokladům se dostanete dál.
        </p>
        <a href={sourceUrl}>Stáhnout zdrojový kód</a>
      </div>
      <div>
        <h2>Připojení AI asistenta</h2>
        <p>
          Používáte AI asistenta? Přes protokol MCP ho připojíte k záloze evidence stažené do
          počítače. Může v ní číst a s vaším svolením i zapisovat; změny pak do aplikace vrátíte
          načtením zálohy.
        </p>
        <a href="https://github.com/vtichy/tvujdoklad/blob/main/docs/mcp.md">Návod na GitHubu</a>
      </div>
    </section>
  );
}
