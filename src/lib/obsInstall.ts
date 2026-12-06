// Ajout d'un overlay à la scène d'OBS, depuis le site : le navigateur parle au serveur WebSocket d'OBS (ws://127.0.0.1),
// crée la source Navigateur avec la bonne adresse et la bonne taille, ou met à jour celle qui porte déjà ce nom.
// Rien ne passe par le serveur du site : le mot de passe d'OBS ne quitte pas ce navigateur.
import { ObsClient, type ObsClientOptions, type ObsError } from '../overlay/obs';

export const OVERLAY_WIDTH = 580;
export const OVERLAY_HEIGHT = 1000;

export interface InstallTarget {
  /** Nom de la source dans OBS : une source de ce nom est mise à jour au lieu d'être créée en double. */
  name: string;
  url: string;
  width?: number;
  height?: number;
}

export interface InstallResult { scene: string; created: boolean; addedToScene: boolean }

type Requester = Pick<ObsClient, 'request'>;

/**
 * Le site est privé : la source d'OBS n'a pas le cookie du navigateur. Si le joueur colle son lien d'accès
 * (…?acces=<clé>) ou la clé seule, on la renvoie pour l'ajouter à l'adresse de la source ; sinon chaîne vide.
 */
export function accessKeyFrom(text: string): string {
  const t = text.trim();
  if (!t) return '';
  try {
    const k = new URL(t).searchParams.get('acces');
    if (k) return /^[\w.~-]{24,200}$/.test(k) ? k : '';
  } catch { /* ce n'est pas une adresse : peut-être la clé seule */ }
  return /^[\w.~-]{24,200}$/.test(t) ? t : '';
}

/** L'adresse de la source, avec la clé d'accès au site si elle est donnée. */
export function withAccess(url: string, access: string): string {
  if (!access) return url;
  const u = new URL(url);
  u.searchParams.set('acces', access);
  return u.toString();
}

/** Ouvre la connexion à OBS ; la promesse échoue avec le motif (mot de passe, OBS fermé…). */
export function connectObs(port: number, password: string, createSocket?: ObsClientOptions['createSocket']): Promise<ObsClient> {
  return new Promise((ok, ko) => {
    let settled = false;
    const client: ObsClient = new ObsClient({
      port, password, createSocket,
      onReady: () => { settled = true; ok(client); },
      onClose: (error: ObsError | '') => { if (!settled) { settled = true; ko(new Error(error || 'OBS ne répond pas')); } },
    });
  });
}

/** Crée la source dans la scène affichée, ou met à jour celle qui existe (et l'ajoute à la scène si elle n'y est pas). */
export async function installSource(obs: Requester, t: InstallTarget): Promise<InstallResult> {
  const width = t.width ?? OVERLAY_WIDTH, height = t.height ?? OVERLAY_HEIGHT;
  const settings = { url: t.url, is_local_file: false, width, height };
  const cur = await obs.request('GetCurrentProgramScene');
  const scene = String(cur.sceneName ?? cur.currentProgramSceneName ?? '');
  if (!scene) throw new Error('aucune scène affichée dans OBS');
  const { inputs } = await obs.request('GetInputList') as { inputs?: { inputName: string }[] };
  if ((inputs ?? []).some((i) => i.inputName === t.name)) {
    await obs.request('SetInputSettings', { inputName: t.name, inputSettings: settings, overlay: true });
    const { sceneItems } = await obs.request('GetSceneItemList', { sceneName: scene }) as { sceneItems?: { sourceName: string }[] };
    const here = (sceneItems ?? []).some((i) => i.sourceName === t.name);
    if (!here) await obs.request('CreateSceneItem', { sceneName: scene, sourceName: t.name });
    return { scene, created: false, addedToScene: !here };
  }
  const made = await obs.request('CreateInput', { sceneName: scene, inputName: t.name, inputKind: 'browser_source', inputSettings: settings, sceneItemEnabled: true });
  // posée en haut à droite : le coin en haut à gauche du jeu doit rester libre, c'est là que le compteur lit
  try {
    const video = await obs.request('GetVideoSettings');
    const x = Math.max(0, Number(video.baseWidth) - width);
    if (Number.isFinite(x) && made.sceneItemId != null) {
      await obs.request('SetSceneItemTransform', { sceneName: scene, sceneItemId: made.sceneItemId, sceneItemTransform: { positionX: x, positionY: 0 } });
    }
  } catch { /* la source est créée ; tant pis pour le placement, il se fait à la souris */ }
  return { scene, created: true, addedToScene: true };
}

const HELP: Record<string, string> = {
  'OBS ne répond pas': "OBS ne répond pas. Ouvre OBS sur ce PC, puis Outils > Paramètres du serveur WebSocket : coche « Activer le serveur WebSocket », vérifie le port, Appliquer. Si ton navigateur demande l'accès au réseau local, autorise-le.",
  'mot de passe demandé par OBS': 'OBS demande un mot de passe : copie-le depuis Outils > Paramètres du serveur WebSocket > Afficher les informations de connexion.',
  'mot de passe refusé': 'Mot de passe refusé par OBS. Recopie-le depuis Outils > Paramètres du serveur WebSocket > Afficher les informations de connexion.',
  'connexion refusée par le navigateur': "Ton navigateur bloque la connexion à OBS. Essaie depuis Chrome ou Edge, sur le PC où tourne OBS.",
};
/** Message à afficher pour une erreur de connexion ou d'installation. */
export const installErrorText = (e: unknown) => {
  const m = String((e as Error)?.message || e);
  return HELP[m] || 'Installation impossible : ' + m + '.';
};
