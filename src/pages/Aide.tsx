import { Layout } from '../site/Layout';
import './aide.css';

const FIXES: [string, string][] = [
  ["Le serveur WebSocket d'OBS ne répond pas", "Le serveur n'est pas activé, ou pas validé avec Appliquer, ou le port n'est pas le même dans OBS et dans le panneau."],
  ['OBS demande un mot de passe / mot de passe refusé', "Recopie le mot de passe depuis « Afficher les informations de connexion » dans le panneau de l'overlay."],
  ['Aucune capture de jeu trouvée', 'Choisis ta source Dofus dans la liste « Source du jeu (OBS) » du panneau.'],
  ['Connecté, mais « bandeau des Songes pas encore vu »', "Tu n'es pas dans une salle des Songes, ou le coin en haut à gauche du jeu est caché ou rogné dans ta capture."],
];

export function Aide() {
  return (
    <Layout page="aide" narrow>
      <h1>Overlay Songes Infinis</h1>
      <p className="muted">Compteur de run pour OBS : salle en cours sur 26, palier, difficulté, runs, légendes, dernier drop, coffres.</p>

      <div className="row" style={{ margin: '6px 0 4px' }}><a className="btn" href="/reglages">Créer mon overlay</a><a className="btn ghost" href="/galerie">Galerie des designs</a></div>

      <h2>1. Ajouter l'overlay dans OBS</h2>
      <ol>
        <li>Sources &gt; <b>+</b> &gt; <b>Navigateur</b>.</li>
        <li>URL : <code>{location.origin + '/overlay?k=…  (ton adresse est sur la page Mon overlay)'}</code></li>
        <li>Largeur <b>580</b>, hauteur <b>1000</b>.</li>
      </ol>
      <p>Réglages : clic droit sur la source &gt; <b>Interagir</b>, puis clic sur le compteur. Tout reste enregistré dans ton OBS.</p>

      <h2>2. Suivi automatique (rien à installer)</h2>
      <p>L'overlay peut suivre ta run tout seul : salle, palier, difficulté et nouvelles runs. Il demande à OBS une image de ta capture de jeu et y lit le texte des Songes, en haut à gauche. C'est à faire une seule fois par PC.</p>
      <ol>
        <li>Dans OBS, ouvre <b>Outils &gt; Paramètres du serveur WebSocket</b>.</li>
        <li>Coche <b>Activer le serveur WebSocket</b>. Laisse le port sur <b>4455</b>.</li>
        <li>Laisse <b>Activer l'authentification</b> coché : sans mot de passe, n'importe quelle page web ouverte sur ton PC pourrait piloter ton OBS.</li>
        <li>Clique <b>Afficher les informations de connexion</b> et copie le <b>mot de passe du serveur</b>. Ferme avec <b>Appliquer</b> puis <b>OK</b>.</li>
        <li>Clic droit sur la source de l'overlay &gt; <b>Interagir</b>, clique sur le compteur pour ouvrir ses réglages.</li>
        <li>Colle le mot de passe dans le champ <b>Mot de passe</b> de la ligne « WebSocket OBS », et vérifie que <b>Suivi auto</b> est coché.</li>
        <li>Dans la liste <b>Source du jeu (OBS)</b>, choisis ta capture de Dofus si elle n'a pas été trouvée toute seule.</li>
        <li>La ligne « Suivi auto » du panneau passe au vert. Entre dans une salle des Songes : le compteur se met à jour.</li>
      </ol>
      <p className="muted">Ton mot de passe reste dans ton OBS, il n'est jamais envoyé au site. L'image du jeu non plus, et rien ne touche au jeu.</p>

      <h2>3. Où poser le compteur sur ta scène</h2>
      <p>Laisse libre le coin en haut à gauche du jeu : c'est là que Dofus écrit la profondeur, le palier et la difficulté, et c'est cette zone que le compteur lit. Si le compteur, ta cam ou une autre source la recouvre, la lecture peut se bloquer et tes viewers ne voient plus l'info du jeu.</p>
      <div className="zone" role="img" aria-label="Schéma d'une scène : zone à laisser libre en haut à gauche, compteur placé en haut à droite">
        <i className="no">Zone lue : à laisser libre</i><i className="ok">Le compteur, ici par exemple</i><i className="g">Ta capture de jeu</i>
      </div>

      <h2>4. Si ça ne se met pas à jour</h2>
      <p>La ligne « Suivi auto » du panneau de réglages dit ce qui manque.</p>
      <dl className="fix">{FIXES.map(([t, d]) => [<dt key={t}>{t}</dt>, <dd key={t + 'd'}>{d}</dd>])}</dl>
      <p className="muted">Après un changement dans OBS : clic droit sur la source &gt; Actualiser. Sans le suivi, le compteur se règle à la main avec ses boutons.</p>
    </Layout>
  );
}
