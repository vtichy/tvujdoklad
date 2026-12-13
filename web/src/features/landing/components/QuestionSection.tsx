import { landingQuestions } from '../model/landingQuestions';

const featuredGuides = [
  { href: '/navody/faktura-online-zdarma', label: 'Faktura online zdarma' },
  { href: '/navody/vzor-faktury', label: 'Vzor faktury' },
  { href: '/navody/faktura-neplatce-dph', label: 'Faktura neplátce DPH' },
  { href: '/navody/kontrolni-hlaseni', label: 'Kontrolní hlášení' },
  { href: '/navody/priznani-k-dph', label: 'Přiznání k DPH' },
  { href: '/navody/vydajovy-pausal', label: 'Výdajový paušál OSVČ' },
];

export function QuestionSection({ selfHosted }: { selfHosted: boolean }) {
  return (
    <section className="questions">
      <h2>Časté otázky</h2>
      <dl className="question-list">
        {landingQuestions(selfHosted).map(({ question, answer }) => (
          <div key={question}>
            <dt>{question}</dt>
            <dd>{answer}</dd>
          </div>
        ))}
      </dl>
      <nav className="question-guides" aria-label="Návody k fakturaci a daním">
        {featuredGuides.map((guide) => (
          <a key={guide.href} href={guide.href}>
            {guide.label}
          </a>
        ))}
        <a href="/navody">Všechny návody</a>
      </nav>
    </section>
  );
}
