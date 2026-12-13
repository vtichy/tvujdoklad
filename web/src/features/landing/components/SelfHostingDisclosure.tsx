const repositoryUrl = 'https://github.com/vtichy/tvujdoklad';

const commands = [
  `git clone ${repositoryUrl}.git`,
  'cd tvujdoklad',
  'cp .env.example .env',
  'docker compose up --build -d',
];

/** Self-hosting, kept folded under the plans for the few readers who look for it. */
export function SelfHostingDisclosure() {
  return (
    <details className="self-hosting">
      <summary>Chcete aplikaci provozovat sami?</summary>
      <div className="self-hosting-body">
        <div>
          <h3>Provoz na vlastním serveru</h3>
          <p>
            Aplikaci si můžete nainstalovat na vlastní server a používat účty i šifrované úložiště
            bez předplatného. O aktualizace a zálohy se staráte sami.
          </p>
          <a
            className="self-hosting-guide"
            href={`${repositoryUrl}/blob/main/docs/self-hosting.md`}
          >
            Návod k instalaci na GitHubu
          </a>
        </div>
        <pre className="terminal">
          <code>
            {commands.map((command) => (
              <span key={command}>{command}</span>
            ))}
          </code>
        </pre>
      </div>
    </details>
  );
}
