import { guideImage, guideGroups, guidePath } from '../model/guides';

export function GuideList() {
  return (
    <div className="guide-index">
      <header>
        <h1>Návody pro OSVČ</h1>
        <p>Šablony faktur ke stažení, QR platby a postupy pro daňová přiznání.</p>
        <nav aria-label="Témata návodů">
          {guideGroups.map((group) => (
            <a key={group.id} href={'#' + group.id}>
              {group.title}
            </a>
          ))}
        </nav>
      </header>
      <div>
        {guideGroups.map(({ id, title, articles }) => (
          <section key={id} id={id}>
            <h2>{title}</h2>
            {articles.map((guide) => (
              <a className="guide-row" key={guide.slug} href={guidePath(guide)}>
                <img width="144" height="108" loading="lazy" src={guideImage(guide, true)} alt="" />
                <div>
                  <h3>{guide.title}</h3>
                  <p>{guide.description}</p>
                </div>
              </a>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
