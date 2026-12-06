import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Design } from '../lib/api';

export type Page = 'home' | 'songes' | 'galerie' | 'reglages' | 'forgemagie' | 'forge-reglages' | 'forge-galerie' | 'multi-reglages' | 'farm-reglages' | 'aide' | 'admin' | 'masque-chat';

type Icon = 'home' | 'songes' | 'forge' | 'multi' | 'farm' | 'chat' | 'help';

/** Le rail du lanceur : l'accueil, un onglet par overlay (dans ses couleurs), les outils, puis l'aide. */
const RAIL: { href: string; label: string; pages: Page[]; icon: Icon }[] = [
  { href: '/', label: 'Overlays', pages: ['home'], icon: 'home' },
  { href: '/songes', label: 'Songes Infinis', pages: ['songes', 'reglages', 'galerie'], icon: 'songes' },
  { href: '/forgemagie', label: 'Forgemagie', pages: ['forgemagie', 'forge-reglages', 'forge-galerie'], icon: 'forge' },
  { href: '/reglages?o=multi', label: 'Multi', pages: ['multi-reglages'], icon: 'multi' },
  { href: '/reglages?o=farm', label: 'Farm', pages: ['farm-reglages'], icon: 'farm' },
  { href: '/masque-chat', label: 'Masque chat', pages: ['masque-chat'], icon: 'chat' },
];
const HELP = { href: '/aide', label: 'Aide', pages: ['aide', 'admin'] as Page[], icon: 'help' as const };

/** Sous-menus : les pages de chaque overlay (présentation, réglages personnels…). */
const SUBNAVS: { label: string; tone: 'songes' | 'forge'; links: [Page, string, string][] }[] = [
  { label: 'Songes Infinis', tone: 'songes', links: [['songes', '/songes', 'Présentation'], ['reglages', '/reglages', 'Mon overlay'], ['galerie', '/galerie', 'Galerie des designs']] },
  { label: 'Forgemagie', tone: 'forge', links: [['forgemagie', '/forgemagie', 'Présentation'], ['forge-reglages', '/reglages?o=forge', 'Mon overlay'], ['forge-galerie', '/galerie?o=forge', 'Galerie des designs']] },
];

/** Icônes du rail, façon Riot Client : la maison, les initiales de chaque overlay, le livre de l'aide. */
function RailIcon({ icon }: { icon: Icon }) {
  if (icon === 'songes' || icon === 'forge' || icon === 'multi' || icon === 'farm') {
    return <span className="mono" aria-hidden="true">{icon === 'songes' ? 'SI' : icon === 'forge' ? 'FM' : icon === 'farm' ? 'FA' : 'S+F'}</span>;
  }
  if (icon === 'chat') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="line">
        <path d="M4 5h16v11H9l-5 4Z" /><path d="M8 9h8M8 12.5h5" /><path d="M3 3l18 18" />
      </svg>
    );
  }
  if (icon === 'help') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="line">
        <path d="M4 5a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2Z" /><path d="M4 20a2 2 0 0 0 2 2h12v-4" /><path d="M8 7.5h6M8 11h4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="line home-glyph">
      <path d="M3.5 11 12 4l8.5 7" /><path d="M6 9.5V20h12V9.5" /><path d="M10 20v-5.5h4V20" />
    </svg>
  );
}

/** Le menu du site, comme un lanceur de jeux : un rail d'icônes à gauche, le même sur toutes les pages. */
export function SiteRail({ page }: { page: Page }) {
  const item = (n: typeof RAIL[number] | typeof HELP) => (
    <a key={n.href} href={n.href} className={'rail-item ' + n.icon} aria-current={n.pages.includes(page) ? 'page' : undefined}>
      <span className="rail-ic"><RailIcon icon={n.icon} /></span>
      <span className="rail-label">{n.label}</span>
    </a>
  );
  // La barre blanche part de l'onglet de la page précédente et glisse jusqu'à celui-ci.
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const on = nav.current?.querySelector<HTMLElement>('[aria-current]');
    const el = pill.current;
    if (!on || !el) return;
    const to = on.offsetTop + 14;
    let from: number | null = null;
    try { from = Number(sessionStorage.getItem('rail-pill')) || null; sessionStorage.setItem('rail-pill', String(to)); } catch { /* stockage indisponible */ }
    el.style.transition = 'none';
    el.style.top = (from ?? to) + 'px';
    el.style.opacity = '1';
    void el.offsetHeight;
    el.style.transition = '';
    el.style.top = to + 'px';
  }, [page]);
  return (
    <nav className="rail" aria-label="Principale" ref={nav}>
      <span className="rail-pill" ref={pill} aria-hidden="true" />
      {RAIL.map(item)}
      <span className="rail-gap" />
      {item(HELP)}
    </nav>
  );
}

/** Onglets d'un overlay (présentation, mon overlay, galerie), en haut de la page. */
function SubNav({ page }: { page: Page }) {
  const sub = SUBNAVS.find((n) => n.links.some(([p]) => p === page));
  if (!sub) return null;
  return (
    <nav className={'bar-sub ' + sub.tone} aria-label={sub.label}>
      {sub.links.map(([p, href, label]) => <a key={p} href={href} aria-current={p === page ? 'page' : undefined}>{label}</a>)}
    </nav>
  );
}

export function Layout({ page, narrow, bleed, children }: { page: Page; narrow?: boolean; bleed?: boolean; children: ReactNode }) {
  return (
    <div className="app">
      <SiteRail page={page} />
      <div className="app-main">
        <SubNav page={page} />
        <main className={bleed ? 'bleed' : narrow ? 'narrow' : undefined}>{children}</main>
        <footer>Site de fans, non affilié à Ankama. Dofus, la forgemagie et les Songes Infinis appartiennent à Ankama.</footer>
      </div>
    </div>
  );
}

/** Aperçu d'un design : l'image, la plaque du compteur, et la partie « par-dessus » s'il y en a une. */
export function DesignView({ design }: { design: Design }) {
  return (
    <div className={'view' + (design.kind === 'forge' ? ' forge' : '')}>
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
