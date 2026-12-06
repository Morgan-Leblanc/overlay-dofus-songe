import { accessKeyFrom, connectObs, installErrorText, installSource, withAccess } from './obsInstall';
import { createFakeSocket, FakeSocket, flush } from '../test/fakeObs';

const KEY = 'k'.repeat(32);
const TARGET = { name: 'Overlay - Songes Infinis', url: 'https://site.test/overlay?k=' + KEY };

/** Un faux OBS qui répond à chaque requête selon son type, et garde la liste de ce qu'on lui a demandé. */
function fakeObs(answers: Record<string, unknown | ((d: any) => unknown)>) {
  const calls: { type: string; data: any }[] = [];
  return {
    calls,
    request: async (type: string, data: Record<string, unknown> = {}) => {
      calls.push({ type, data });
      const a = answers[type];
      if (a === undefined) throw new Error('requête inattendue ' + type);
      return (typeof a === 'function' ? a(data) : a) as Record<string, unknown>;
    },
  };
}

describe('accessKeyFrom / withAccess', () => {
  const access = 'a'.repeat(30);
  it("lit la clé dans un lien d'accès, ou la prend telle quelle", () => {
    expect(accessKeyFrom('https://overlay-dofus.vercel.app/?acces=' + access)).toBe(access);
    expect(accessKeyFrom('  https://overlay-dofus.vercel.app/reglages?o=farm&acces=' + access + ' ')).toBe(access);
    expect(accessKeyFrom(access)).toBe(access);
  });
  it('refuse ce qui ne ressemble pas à une clé', () => {
    expect(accessKeyFrom('')).toBe('');
    expect(accessKeyFrom('trop-court')).toBe('');
    expect(accessKeyFrom('https://overlay-dofus.vercel.app/reglages')).toBe('');
    expect(accessKeyFrom('https://x.test/?acces=<script>')).toBe('');
  });
  it("ajoute la clé à l'adresse de la source sans toucher au reste", () => {
    expect(withAccess(TARGET.url, '')).toBe(TARGET.url);
    expect(withAccess(TARGET.url, access)).toBe(TARGET.url + '&acces=' + access);
  });
});

describe('installSource', () => {
  it('crée la source Navigateur dans la scène affichée et la pose en haut à droite', async () => {
    const obs = fakeObs({
      GetCurrentProgramScene: { sceneName: 'Dofus' }, GetInputList: { inputs: [{ inputName: 'Webcam' }] },
      CreateInput: { sceneItemId: 12 }, GetVideoSettings: { baseWidth: 1920, baseHeight: 1080 }, SetSceneItemTransform: {},
    });
    expect(await installSource(obs, TARGET)).toEqual({ scene: 'Dofus', created: true, addedToScene: true });
    expect(obs.calls.find((c) => c.type === 'CreateInput')!.data).toEqual({
      sceneName: 'Dofus', inputName: TARGET.name, inputKind: 'browser_source', sceneItemEnabled: true,
      inputSettings: { url: TARGET.url, is_local_file: false, width: 580, height: 1000 },
    });
    expect(obs.calls.find((c) => c.type === 'SetSceneItemTransform')!.data).toEqual({ sceneName: 'Dofus', sceneItemId: 12, sceneItemTransform: { positionX: 1340, positionY: 0 } });
  });

  it("met à jour la source du même nom au lieu d'en créer une autre, sans la déplacer", async () => {
    const obs = fakeObs({
      GetCurrentProgramScene: { currentProgramSceneName: 'Dofus' }, GetInputList: { inputs: [{ inputName: TARGET.name }] },
      SetInputSettings: {}, GetSceneItemList: { sceneItems: [{ sourceName: TARGET.name }] },
    });
    expect(await installSource(obs, TARGET)).toEqual({ scene: 'Dofus', created: false, addedToScene: false });
    expect(obs.calls.map((c) => c.type)).toEqual(['GetCurrentProgramScene', 'GetInputList', 'SetInputSettings', 'GetSceneItemList']);
    expect(obs.calls[2].data).toMatchObject({ inputName: TARGET.name, overlay: true, inputSettings: { url: TARGET.url, is_local_file: false } });
  });

  it("ajoute à la scène une source qui existe ailleurs dans OBS", async () => {
    const obs = fakeObs({
      GetCurrentProgramScene: { sceneName: 'Dofus' }, GetInputList: { inputs: [{ inputName: TARGET.name }] },
      SetInputSettings: {}, GetSceneItemList: { sceneItems: [] }, CreateSceneItem: { sceneItemId: 3 },
    });
    expect(await installSource(obs, TARGET)).toEqual({ scene: 'Dofus', created: false, addedToScene: true });
    expect(obs.calls.at(-1)).toEqual({ type: 'CreateSceneItem', data: { sceneName: 'Dofus', sourceName: TARGET.name } });
  });

  it("garde la source créée même si le placement échoue", async () => {
    const obs = fakeObs({
      GetCurrentProgramScene: { sceneName: 'Dofus' }, GetInputList: { inputs: [] }, CreateInput: { sceneItemId: 1 },
      GetVideoSettings: () => { throw new Error('refusé'); },
    });
    expect((await installSource(obs, TARGET)).created).toBe(true);
  });

  it('échoue clairement sans scène affichée', async () => {
    await expect(installSource(fakeObs({ GetCurrentProgramScene: {} }), TARGET)).rejects.toThrow('aucune scène');
  });
});

describe('connectObs', () => {
  it("se résout une fois OBS identifié", async () => {
    const p = connectObs(4455, '', createFakeSocket);
    const ws = FakeSocket.last!;
    expect(ws.url).toBe('ws://127.0.0.1:4455');
    ws.emit(0, {}); await flush(); ws.emit(2, {});
    expect((await p).ready).toBe(true);
  });
  it('échoue avec le motif quand OBS demande un mot de passe ou ne répond pas', async () => {
    const p = connectObs(4455, '', createFakeSocket);
    FakeSocket.last!.emit(0, { authentication: { salt: 's', challenge: 'c' } });
    await expect(p).rejects.toThrow('mot de passe demandé par OBS');
    const q = connectObs(4455, '', createFakeSocket);
    FakeSocket.last!.drop(1006);
    await expect(q).rejects.toThrow('OBS ne répond pas');
  });
});

describe('installErrorText', () => {
  it('donne une consigne pour les erreurs connues, le message brut sinon', () => {
    expect(installErrorText(new Error('mot de passe refusé'))).toContain('Recopie-le');
    expect(installErrorText(new Error('truc'))).toBe('Installation impossible : truc.');
  });
});
