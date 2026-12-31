import { GROUPS, type Part } from './parts';
import { TEXTS } from './texts';

function Licence({ part }: { part: Part }) {
  if (part.text) return <a className="lic-tag" href={`#${part.text}`}>{part.licence}</a>;
  if (part.licenceHref) return <a className="lic-tag" href={part.licenceHref} rel="noopener">{part.licence}</a>;
  return <span className="lic-tag">{part.licence}</span>;
}

/** /licences: what Momento is made with. The rows are in parts.ts, the licences in full in texts.ts */
export default function LicencesBody() {
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="top">
        <a className="brand" href="/"><img src="assets/momento-icon.png" alt="" />Momento</a>
        <a className="back" href="/">Back to Momento</a>
      </header>

      <main id="main-content">
        <h1>Licences</h1>
        <p className="updated">Last updated 31 December 2026</p>

        {/* The words are in English only for now, so the site doesn't translate odd pieces of them */}
        <div className="lic" data-no-i18n="" lang="en" dir="ltr">
          <p className="lede">Momento is © 2026 Studio Hexarch. All rights reserved. It&apos;s also built with fonts, photos and software made by other people, listed here with our thanks. Each one is used under its own licence.</p>

          <nav className="lic-nav" aria-label="On this page">
            <ul>
              {GROUPS.map((g) => <li key={g.id}><a href={`#${g.id}`}>{g.title}</a></li>)}
              <li><a href="#full">Licences in full</a></li>
            </ul>
          </nav>

          {GROUPS.map((g) => (
            <section key={g.id} aria-labelledby={g.id}>
              <h2 id={g.id}>{g.title}</h2>
              <p className="lic-intro">{g.intro}</p>
              <ul className="lic-list">
                {g.parts.map((p) => (
                  <li key={p.name + p.by}>
                    <div className="lic-what">
                      <h3>{p.href ? <a href={p.href} rel="noopener">{p.name}</a> : p.name}</h3>
                      <p>{p.use}</p>
                      <p className="lic-by">By {p.by}</p>
                    </div>
                    <Licence part={p} />
                  </li>
                ))}
              </ul>
              {g.id === 'server' && <p className="lic-intro">These also use smaller packages of their own, mostly under the MIT, BSD, ISC and Apache licences.</p>}
            </section>
          ))}

          <section aria-labelledby="full">
            <h2 id="full">Licences in full</h2>
            <p className="lic-intro">The complete wording of the licences that ask for it. Tap one to open it.</p>
            {TEXTS.map((t) => (
              <details key={t.id} id={t.id} className="lic-full">
                <summary>{t.title}</summary>
                <ul>{t.notices.map((n) => <li key={n}>{n}</li>)}</ul>
                <div className="lic-text">{t.text.map((x, i) => <p key={i}>{x}</p>)}</div>
              </details>
            ))}
          </section>

          <p>Think we&apos;ve missed someone, or got a credit wrong? Email <a href="mailto:team@hexarch.org?subject=Licences">team@hexarch.org</a> and we&apos;ll fix it.</p>
        </div>
      </main>

      <footer>© 2026 Studio Hexarch · <a href="/">Momento</a> · <a href="terms">Terms</a> · <a href="privacy">Privacy</a> · <a href="support">Support</a></footer>
    </>
  );
}
