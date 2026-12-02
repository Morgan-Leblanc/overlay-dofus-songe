import type { ReactNode } from 'react';
import type { Design } from '../lib/api';

export type Page = 'home' | 'galerie' | 'reglages' | 'aide' | 'admin';

const NAV: [Page, string, string][] = [['galerie', '/galerie', 'Galerie'], ['reglages', '/reglages', 'Mon overlay'], ['aide', '/aide', 'Aide']];

export function Layout({ page, narrow, children }: { page: Page; narrow?: boolean; children: ReactNode }) {
  return (
    <>
      <header className="top">
        <a className="mark" href="/">Songes <i>infinis</i></a>
        <nav>
          {NAV.map(([p, href, label]) => <a key={p} href={href} aria-current={p === page ? 'page' : undefined}>{label}</a>)}
        </nav>
      </header>
      <main className={narrow ? 'narrow' : undefined}>{children}</main>
      <footer>Site de fans, non affilié à Ankama. Dofus et les Songes Infinis appartiennent à Ankama.</footer>
    </>
  );
}

/** Aperçu d'un design : l'image, la plaque du compteur, et la partie « par-dessus » s'il y en a une. */
export function DesignView({ design }: { design: Design }) {
  return (
    <div className="view">
      <img src={design.back} alt="" loading="lazy" />
      <div className="plate" />
      {design.front && <img src={design.front} alt="" className="front" loading="lazy" />}
    </div>
  );
}

export function DesignInfo({ design, children }: { design: Design; children?: ReactNode }) {
  return (
    <div className="info">
      <b>{design.name}</b>
      <span>par {design.author}</span>
      {children}
    </div>
  );
}
