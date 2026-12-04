import { Layout } from '../site/Layout';
import './aide.css';

const FIXES: [string, string][] = [
  ["Le serveur WebSocket d'OBS ne répond pas", "Le serveur n'est pas activé, ou pas validé avec Appliquer, ou le port n'est pas le même dans OBS et dans le panneau."],
  ['OBS demande un mot de passe / mot de passe refusé', "Recopie le mot de passe depuis « Afficher les informations de connexion » dans le panneau de l'overlay."],
  ['Aucune capture de jeu trouvée', 'Choisis ta source Dofus dans la liste « Source du jeu (OBS) » du panneau.'],
  ['Connecté, mais « bandeau des Songes pas encore vu »', "Tu n'es pas dans une salle des Songes, ou le coin en haut à gauche du jeu est caché ou rogné dans ta capture."],
];

const FORGE_FIXES: [string, string][] = [
  ["J'ai déplacé la fenêtre de forgemagie en jeu", 'Rouvre le panneau et clique « Recadrer la fenêtre de forgemagie ».'],
  ['Un exo est passé mais rien ne s’affiche', 'Vérifie qu’il est coché dans « Exos annoncés » et que la ligne « Suivi auto » est verte. Le bouton « Tester l’annonce d’exo » montre l’animation sans attendre.'],
  ["L'objet était déjà exo quand j'ai ouvert la forge", 'Il n’est pas annoncé : seul un exo qui apparaît pendant que tu forgemages déclenche l’annonce.'],
];

export function Aide() {
  return (
    <Layout page="aide" narrow>
      <h1>Aide</h1>
      <p className="muted">Installer les overlays dans OBS, brancher le suivi automatique, et quoi faire si ça ne suit pas.</p>
      <nav className="row" aria-label="Sommaire" style={{ margin: '6px 0 4px' }}>
        <a className="btn ghost" href="#obs">Le serveur WebSocket d'OBS</a>
        <a className="btn ghost" href="#songes">Songes Infinis</a>
        <a className="btn ghost" href="#forge">Forgemagie</a>
        <a className="btn ghost" href="#multi">Les deux dans une source</a>
      </nav>

      <h2 id="obs">Brancher OBS (une fois par PC, pour les deux overlays)</h2>
      <p>Les overlays suivent le jeu tout seuls : ils demandent à OBS une image de ta capture et y lisent le texte. Rien à installer, mais il faut ouvrir la porte d'OBS.</p>
      <ol>
        <li>Dans OBS, ouvre <b>Outils &gt; Paramètres du serveur WebSocket</b>.</li>
        <li>Coche <b>Activer le serveur WebSocket</b>. Laisse le port sur <b>4455</b>.</li>
        <li>Laisse <b>Activer l'authentification</b> coché : sans mot de passe, n'importe quelle page web ouverte sur ton PC pourrait piloter ton OBS.</li>
        <li>Clique <b>Afficher les informations de connexion</b> et copie le <b>mot de passe du serveur</b>. Ferme avec <b>Appliquer</b> puis <b>OK</b>.</li>
        <li>Clic droit sur la source de l'overlay &gt; <b>Interagir</b>, clique sur l'overlay pour ouvrir son panneau.</li>
        <li>Colle le mot de passe dans la ligne « WebSocket OBS », et vérifie que <b>Suivi auto</b> est coché.</li>
      </ol>
      <p className="muted">Ton mot de passe reste dans ton OBS, il n'est jamais envoyé au site. L'image du jeu non plus, et rien ne touche au jeu.</p>
      <p>L'apparence (police, couleurs, images, cases affichées) se règle dans l'atelier de la page <b>Mon overlay</b> du site ; le panneau d'OBS ne garde que les compteurs, la connexion et le suivi.</p>
      <p>Après un changement sur Mon overlay (images, apparence, persos), clic droit sur la source dans OBS &gt; <b>Actualiser</b> : l'overlay lit tes réglages une fois, à son ouverture.</p>

      <h2 id="songes">Songes Infinis</h2>
      <h3>Ajouter le compteur</h3>
      <ol>
        <li>Crée ton overlay sur <a href="/reglages">Mon overlay</a> : tes personnages, puis ton adresse personnelle.</li>
        <li>Dans OBS, Sources &gt; <b>+</b> &gt; <b>Navigateur</b>, URL : <code>{location.origin + '/overlay?k=…  (ton adresse est sur la page Mon overlay)'}</code></li>
        <li>Largeur <b>580</b>, hauteur <b>1000</b>.</li>
        <li>Branche OBS (ci-dessus), puis choisis ta capture de Dofus dans <b>Source du jeu (OBS)</b> si elle n'a pas été trouvée toute seule. Entre dans une salle des Songes : le compteur se met à jour.</li>
      </ol>

      <h3>Où poser le compteur sur ta scène</h3>
      <p>Laisse libre le coin en haut à gauche du jeu : c'est là que Dofus écrit la profondeur, le palier et la difficulté, et c'est cette zone que le compteur lit. Si le compteur, ta cam ou une autre source la recouvre, la lecture peut se bloquer.</p>
      <div className="zone" role="img" aria-label="Schéma d'une scène : zone à laisser libre en haut à gauche, compteur placé en haut à droite">
        <i className="no">Zone lue : à laisser libre</i><i className="ok">Le compteur, ici par exemple</i><i className="g">Ta capture de jeu</i>
      </div>

      <h3>Si ça ne se met pas à jour</h3>
      <p>La ligne « Suivi auto » du panneau dit ce qui manque.</p>
      <dl className="fix">{FIXES.map(([t, d]) => [<dt key={t}>{t}</dt>, <dd key={t + 'd'}>{d}</dd>])}</dl>
      <p className="muted">Après un changement dans OBS : clic droit sur la source &gt; Actualiser. Sans le suivi, le compteur se règle à la main avec ses boutons.</p>

      <h2 id="forge">Forgemagie</h2>
      <h3>Ajouter l'overlay</h3>
      <ol>
        <li>Crée ton overlay sur <a href="/reglages?o=forge">Mon overlay</a> et copie ton adresse.</li>
        <li>Dans OBS, Sources &gt; <b>+</b> &gt; <b>Navigateur</b>, largeur <b>580</b>, hauteur <b>1000</b>, avec cette adresse.</li>
        <li>Branche OBS (ci-dessus).</li>
        <li>Ouvre la forge en jeu, clique <b>Cadrer la fenêtre de forgemagie</b> dans le panneau et trace un rectangle autour. La ligne « Suivi auto » passe au vert.</li>
      </ol>
      <p>Un exo, c'est une ligne écrite en bleu dans la fenêtre de forgemagie. Dans <b>Exos annoncés</b>, tu choisis lesquels déclenchent l'annonce et à partir de quel seuil.</p>

      <h3>Si ça ne suit pas</h3>
      <dl className="fix">{FORGE_FIXES.map(([t, d]) => [<dt key={t}>{t}</dt>, <dd key={t + 'd'}>{d}</dd>])}</dl>

      <h2 id="multi">Les deux dans une seule source</h2>
      <p>L'overlay multi (onglet <a href="/reglages?o=multi">Multi</a> de Mon overlay) remplace les deux sources : elle montre le compteur des Songes par défaut, et la carte de forge quand ta fenêtre de forgemagie est lue.</p>
      <ol>
        <li>Dans OBS, une seule source <b>Navigateur</b>, largeur <b>580</b>, hauteur <b>1000</b>, avec l'adresse double. Retire les sources <code>/overlay</code> et <code>/forge</code> si tu les avais.</li>
        <li>Branche OBS (ci-dessus) : le mot de passe se colle une fois, il sert aux deux.</li>
        <li>Pour régler l'un ou l'autre : clic droit sur la source &gt; <b>Interagir</b>, survole l'overlay et choisis <b>Songes</b> ou <b>Forge</b> en bas à droite, puis clique dessus. Pense à cadrer la fenêtre de forgemagie côté Forge. <b>Auto</b> remet la bascule automatique.</li>
      </ol>
      <p className="muted">Dans l'onglet Multi, tu choisis l'overlay affiché par défaut (ou rien), lequel passe en premier si les deux sont à l'écran, la transition, et au bout de combien de secondes il revient au défaut.</p>
    </Layout>
  );
}
