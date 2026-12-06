import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ObsInstaller } from './ObsInstaller';
import type { connectObs } from '../../lib/obsInstall';

const URL_ = 'https://site.test/overlay?k=' + 'k'.repeat(32);
const ACCESS = 'a'.repeat(30);

/** Un faux OBS : scène « Dofus », sans la source ; garde les requêtes et dit s'il a été fermé. */
function fakeConnect(fail?: string) {
  const calls: { type: string; data: any }[] = [];
  const state = { closed: false, port: 0, password: '' };
  const connect = (async (port: number, password: string) => {
    state.port = port; state.password = password;
    if (fail) throw new Error(fail);
    return {
      close: () => { state.closed = true; },
      request: async (type: string, data: any = {}) => {
        calls.push({ type, data });
        return ({ GetCurrentProgramScene: { sceneName: 'Dofus' }, GetInputList: { inputs: [] }, CreateInput: { sceneItemId: 4 }, GetVideoSettings: { baseWidth: 1920 } } as any)[type] ?? {};
      },
    };
  }) as unknown as typeof connectObs;
  return { connect, calls, state };
}
const open = () => userEvent.click(screen.getByText('Ajouter la source à OBS sans copier-coller'));

describe('ObsInstaller', () => {
  it('crée la source dans la scène affichée, puis ferme la connexion', async () => {
    const obs = fakeConnect();
    render(<ObsInstaller name="Overlay - Songes Infinis" url={URL_} connect={obs.connect} />);
    await open();
    await userEvent.type(screen.getByLabelText("Mot de passe d'OBS"), 'secret');
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter à ma scène' }));
    expect(await screen.findByText(/ajoutée à la scène « Dofus »/)).toBeInTheDocument();
    expect(obs.state).toEqual({ closed: true, port: 4455, password: 'secret' });
    expect(obs.calls.find((c) => c.type === 'CreateInput')!.data).toMatchObject({ inputName: 'Overlay - Songes Infinis', inputSettings: { url: URL_, width: 580, height: 1000 } });
  });

  it("ajoute la clé du lien d'accès à l'adresse de la source", async () => {
    const obs = fakeConnect();
    render(<ObsInstaller name="Overlay - Farm" url={URL_} connect={obs.connect} />);
    await open();
    await userEvent.type(screen.getByLabelText(/Mon lien d'accès au site/), 'https://site.test/?acces=' + ACCESS);
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter à ma scène' }));
    await screen.findByText(/ajoutée à la scène/);
    expect(obs.calls.find((c) => c.type === 'CreateInput')!.data.inputSettings.url).toBe(URL_ + '&acces=' + ACCESS);
  });

  it("refuse un lien d'accès ou un port illisible sans appeler OBS", async () => {
    const obs = fakeConnect();
    render(<ObsInstaller name="Overlay - Farm" url={URL_} connect={obs.connect} />);
    await open();
    await userEvent.type(screen.getByLabelText(/Mon lien d'accès au site/), 'https://site.test/reglages');
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter à ma scène' }));
    expect(screen.getByText(/Lien d'accès non reconnu/)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/Mon lien d'accès au site/));
    await userEvent.clear(screen.getByLabelText("Port d'OBS"));
    await userEvent.type(screen.getByLabelText("Port d'OBS"), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter à ma scène' }));
    expect(screen.getByText(/Port invalide/)).toBeInTheDocument();
    expect(obs.state.port).toBe(0);
  });

  it('explique quoi faire quand OBS refuse le mot de passe', async () => {
    const obs = fakeConnect('mot de passe refusé');
    render(<ObsInstaller name="Overlay - Farm" url={URL_} connect={obs.connect} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter à ma scène' }));
    expect(await screen.findByText(/Mot de passe refusé par OBS/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ajouter à ma scène' })).toBeEnabled();
  });
});
