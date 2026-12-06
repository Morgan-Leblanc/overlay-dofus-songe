import { Layout } from '../site/Layout';
import './aide.css';

const FIXES: [string, string][] = [
  ["Le serveur WebSocket d'OBS ne répond pas", "Le serveur n'est pas activé, ou pas validé avec Appliquer, ou le port n'est pas le même dans OBS et dans le panneau."],
  ['OBS demande un mot de passe / mot de passe refusé', "Recopie le mot de passe depuis « Afficher les informations de connexion » dans le panneau de l'overlay."],
  ['Aucune capture de jeu trouvée', 'Choisis ta source Dofus dans la liste « Source du jeu (OBS) » du panneau.'],
  ['Connecté, mais « bandeau des Songes pas encore vu »', "Tu n'es pas dans une salle des Songes, ou le coin en haut à gauche du jeu est caché ou rogné dans ta capture."],
  ["Une légende droppée n'a pas été comptée", "Ton personnage doit être enregistré sur Mon overlay et parmi les gagnants, la fenêtre « Combat terminé » sur l'onglet Personnage et pas recouverte, et « Drops auto (fin de combat) » coché. En cas de doute sur une icône, rien n'est compté : valide-la à la main (« Légende droppée », « Qui l'a eue », « Valider le drop »)."],
];

const FORGE_FIXES: [string, string][] = [
  ["J'ai déplacé la fenêtre de forgemagie en jeu", 'Rouvre le panneau et clique « Recadrer la fenêtre de forgemagie ».'],
  ['Un exo est passé mais rien ne s’affiche', 'Vérifie qu’il est coché dans « Exos annoncés » et que la ligne « Suivi auto » est verte. Le bouton « Tester l’annonce d’exo » montre l’animation sans attendre.'],
  ["L'objet était déjà exo quand j'ai ouvert la forge", 'Il n’est pas annoncé : seul un exo qui apparaît pendant que tu forgemages déclenche l’annonce.'],
];

const FARM_FIXES: [string, string][] = [
  ['Rien ne compte', "La ligne « Suivi auto » doit être verte et dire « chat lu : N lignes ». Sinon : recadre la zone du chat, vérifie que le chat est ouvert sur l'onglet où s'écrivent les messages d'information, et que « Comptage auto (chat et fin de combat) » est coché."],
  ['Le butin de mes combats ne compte pas', "Il n'est pas écrit dans le chat : cadre la fenêtre « Combat terminé » (bouton dans le panneau). Ton personnage doit être parmi les gagnants et enregistré sur Mon overlay (personnages des Songes), et la fenêtre sur l'onglet Personnage. En cas de doute sur une icône, rien n'est compté : corrige avec +."],
  ['Un gain compte deux fois ou pas du tout', "Active l'heure des messages dans les options du chat de Dofus : chaque ligne devient unique, le suivi ne peut plus la confondre avec la précédente. Corrige ensuite avec − et +."],
  ["J'ai déplacé ou agrandi le chat en jeu", 'Rouvre le panneau et clique « Recadrer la zone du chat ».'],
  ['Un item vendu ou donné dans le chat a compté', "Les lignes écrites par des joueurs (« Pseudo : … », canal entre parenthèses) et les ventes, pertes et échanges sont ignorées. Si ça arrive quand même, retire-le avec − et signale-nous la ligne (elle est affichée dans « Dernière ligne comptée »)."],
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
        <a className="btn ghost" href="#multi">Tous dans une source</a>
        <a className="btn ghost" href="#farm">Farm</a>
        <a className="btn ghost" href="#masque-chat">Masque du chat</a>
      </nav>

      <h2 id="obs">Brancher OBS (une fois par PC, pour tous les overlays)</h2>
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

      <h3>Drops de légende automatiques</h3>
      <p>Avec <b>Drops auto (fin de combat)</b> coché (par défaut, avec le suivi auto), le compteur lit la fenêtre « Combat terminé », où qu'elle s'ouvre, et reconnaît les icônes de légende dans le butin des gagnants. Une légende sur la ligne d'un de tes personnages (ceux de Mon overlay) déclenche la grande apparition, compte, et devient la « Dernière légende » avec la run en cours, comme le bouton « Valider le drop ». Sur la ligne d'un autre gagnant du groupe : le reflet seulement, rien de compté. Les perdants ne sont jamais lus, et chaque combat ne compte qu'une fois, même si tu rouvres la fenêtre ou actualises la source. Sans personnage enregistré, tous les gagnants comptent comme toi.</p>
      <p className="muted">La ligne « Suivi auto » montre le dernier combat lu. La validation à la main reste possible à tout moment.</p>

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

      <h2 id="multi">Tous dans une seule source</h2>
      <p>L'overlay multi (onglet <a href="/reglages?o=multi">Multi</a> de Mon overlay) réunit les Songes, la Forgemagie et le Farm dans une seule source : il montre le compteur des Songes par défaut, la carte de forge quand ta fenêtre de forgemagie est lue, et le farm quand un gain vient d'être compté dans le chat.</p>
      <ol>
        <li>Dans OBS, une seule source <b>Navigateur</b>, largeur <b>580</b>, hauteur <b>1000</b>, avec l'adresse du multi. Retire les sources <code>/overlay</code>, <code>/forge</code> et <code>/farm</code> si tu les avais.</li>
        <li>Branche OBS (ci-dessus) : le mot de passe se colle une fois, il sert aux trois.</li>
        <li>Pour régler l'un d'eux : clic droit sur la source &gt; <b>Interagir</b>, survole l'overlay et choisis <b>Songes</b>, <b>Forge</b> ou <b>Farm</b> en bas à droite, puis clique dessus. Pense à cadrer la fenêtre de forgemagie côté Forge et la zone du chat côté Farm. <b>Auto</b> remet la bascule automatique.</li>
      </ol>
      <p className="muted">Dans l'onglet Multi, tu choisis l'overlay affiché par défaut (ou rien), l'ordre de priorité si plusieurs sont à l'écran (par défaut Songes, puis Forge, puis Farm : le donjon et la forge passent avant le farm), la transition, et au bout de combien de secondes il revient au défaut. Le chat est toujours à l'écran : le farm ne prend la place qu'après un gain, et la rend une fois ce délai passé sans nouveau gain.</p>

      <h2 id="farm">Farm</h2>
      <p>L'overlay Farm affiche les ressources et consommables que tu farmes (jusqu'à 8), avec un compteur et un objectif facultatif pour chacun. Il compte tout seul en lisant les messages de gain dans le chat du jeu (« Vous avez obtenu 12 Blé », « Vous avez récolté… », « +5 … ») et, si tu la cadres, le butin de la fenêtre de fin de combat.</p>
      <h3>Ajouter la source</h3>
      <ol>
        <li>Crée ton overlay sur <a href="/reglages?o=farm">Mon overlay, onglet Farm</a> : règle l'apparence (thème, liste ou grille, objectif affiché ou non) et copie ton adresse.</li>
        <li>Dans OBS, Sources &gt; <b>+</b> &gt; <b>Navigateur</b>, largeur <b>580</b>, hauteur <b>1000</b>, avec cette adresse.</li>
        <li>Branche OBS (ci-dessus) : le même mot de passe que pour les autres overlays.</li>
      </ol>
      <h3>Choisir les items</h3>
      <ol>
        <li>Clic droit sur la source &gt; <b>Interagir</b>, clique sur la carte pour ouvrir le panneau.</li>
        <li>Choisis <b>Ressources</b>, <b>Consommables</b> ou <b>Tous</b>, tape le début du nom (« Blé », « Frêne », « Potion »…) et clique sur l'item dans la liste DofusDB.</li>
        <li>Mets un <b>objectif</b> si tu veux une barre « 124 / 500 » ; laisse 0 pour n'afficher que le compteur. Les boutons <b>−</b> et <b>+</b>, la saisie et <b>0</b> corrigent un compteur à la main.</li>
      </ol>
      <p className="muted">Pour régler tes compteurs sans « Interagir » : ajoute l'adresse du dock (page Mon overlay) dans <b>Docks &gt; Docks de navigateur personnalisés</b>. Le dock et la source partagent les mêmes compteurs.</p>
      <h3>Cadrer la zone du chat</h3>
      <ol>
        <li>En jeu, laisse le chat ouvert sur l'onglet où s'écrivent les messages d'information (gains, récoltes).</li>
        <li>Dans le panneau, clique <b>Cadrer la zone du chat</b> et trace un rectangle autour des lignes de texte, sans les onglets ni la barre de saisie.</li>
        <li>Conseillé : active l'heure des messages dans les options du chat de Dofus. Deux gains identiques à la suite (« 3 Blé », puis encore « 3 Blé ») sont alors reconnus comme deux lignes différentes.</li>
      </ol>
      <p>Ce qui est déjà dans le chat quand la source s'ouvre ne compte pas : seuls les nouveaux messages s'ajoutent. Une ligne qui reste à l'écran ou qui remonte quand le chat défile ne compte qu'une fois.</p>
      <h3>Compter le butin des combats</h3>
      <p>Le butin d'un combat ne s'écrit pas dans le chat : il n'apparaît qu'en icônes dans la fenêtre « Combat terminé ». Le farm sait reconnaître les icônes de tes items suivis.</p>
      <ol>
        <li>Termine un combat et laisse la fenêtre « Combat terminé » ouverte, onglet <b>Personnage</b>.</li>
        <li>Rien à cadrer : la fenêtre est retrouvée toute seule dans la capture, où qu'elle s'ouvre. Si un combat n'est pas compté, tu peux quand même cadrer la zone où elle s'ouvre (<b>Cadrer la fenêtre de fin de combat</b> dans le panneau), même largement.</li>
        <li>Enregistre tes personnages sur <a href="/reglages">Mon overlay</a> (les mêmes que pour les Songes) : seul leur butin compte, jamais celui des autres joueurs ni des monstres. Sans personnage enregistré, tout le butin des gagnants compte.</li>
      </ol>
      <p>Chaque combat ne compte qu'une fois, même si la fenêtre reste ouverte ou que tu la rouvres. Une icône douteuse n'est pas comptée.</p>
      <h3>Si ça ne compte pas</h3>
      <dl className="fix">{FARM_FIXES.map(([t, d]) => [<dt key={t}>{t}</dt>, <dd key={t + 'd'}>{d}</dd>])}</dl>

      <h2 id="masque-chat">Masque du chat</h2>
      <p>Pour cacher à l'antenne tes messages privés, de guilde ou d'alliance : un filtre OBS (plugin gratuit obs-shaderfilter) posé sur une copie rognée de ton chat recouvre les lignes de ces couleurs, sans délai. Pas besoin du serveur WebSocket.</p>
      <p>Tout se règle sur la page <a href="/masque-chat">Masque du chat</a> : dépose une capture, choisis les couleurs, télécharge le filtre, et suis le pas-à-pas.</p>
    </Layout>
  );
}
