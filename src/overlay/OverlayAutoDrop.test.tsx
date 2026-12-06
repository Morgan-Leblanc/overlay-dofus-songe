// Drops auto (fin de combat) : le suivi est simulé (sa lecture de la fenêtre est testée dans tracker.test.ts et
// tests/ocr/songes-drops-reel.test.ts). On vérifie ici que le chemin auto passe par EXACTEMENT le même drop que le
// bouton « Valider le drop » : grande apparition, comptée, « Dernière légende » avec la run ; reflet pour le groupe.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Overlay } from './Overlay';
import { STORAGE_KEY } from './model';
import { LEGENDS_URL, type Legend } from './legends';
import type { TrackerDeps } from './tracker';

const trackers: TrackerDeps[] = [];
vi.mock('./tracker', async (orig) => {
  const real = await orig<typeof import('./tracker')>();
  class FakeTracker {
    constructor(public deps: TrackerDeps) { trackers.push(deps); }
    tick() { return Promise.resolve(); }
    reset() {}
    dispose() {}
    snapshot() { return { connected: false, ocrReady: false, error: '', sources: [], source: '', activeSince: 0, last: null, seenAt: 0 }; }
  }
  return { ...real, AutoTracker: FakeTracker };
});

const DRAGON: Legend = { name: 'Légende du Dragon', img: 'https://img/dragon.png', key: 'legende du dragon' };
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
const deps = () => trackers[trackers.length - 1];

beforeEach(() => {
  trackers.length = 0;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => String(input).startsWith(LEGENDS_URL)
    ? new Response(JSON.stringify({ data: [{ name: { fr: DRAGON.name }, img: DRAGON.img }] }))
    : new Response('{}', { status: 404 }));
});

/** Le drop validé à la main : « Légende du Dragon », qui l'a eue = Moi (ou Le groupe). */
async function manualDrop(group: boolean) {
  fireEvent.click(screen.getByTestId('panel'));
  const form = screen.getByRole('form', { name: 'Réglages' });
  await vi.waitFor(() => expect(within(form).getByRole('option', { name: DRAGON.name, hidden: true })).toBeInTheDocument());
  await userEvent.click(within(form).getByLabelText('Légende droppée'));
  await userEvent.click(within(form).getByRole('option', { name: DRAGON.name }));
  if (group) {
    await userEvent.click(within(form).getByLabelText("Qui l'a eue"));
    await userEvent.click(within(form).getByRole('option', { name: 'Le groupe' }));
  }
  await userEvent.click(within(form).getByRole('button', { name: 'Valider le drop' }));
  fireEvent.click(within(form).getByRole('button', { name: 'Fermer' }));
}

/** Ce qu'on voit et ce qui est gardé après un drop (sans l'empreinte du combat, propre au chemin auto). */
function outcome() {
  const { lastFight: _f, ...kept } = saved();
  return { dom: screen.getByTestId('wrap').innerHTML, kept };
}

describe('drops auto : même drop que le bouton « Valider le drop »', () => {
  it('mon drop : la même grande apparition, comptée, « Dernière légende » et sa run, que le bouton avec « Moi »', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ runs: 12 }));
    const manual = render(<Overlay demo={false} myKey={null} />);
    await manualDrop(false);
    expect(screen.getByTestId('bigdrop')).toHaveTextContent('Run 12');
    const byHand = outcome();
    manual.unmount();

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ runs: 12 }));
    render(<Overlay demo={false} myKey={null} />);
    await vi.waitFor(() => expect(deps().getLegends!()).toHaveLength(1));
    act(() => deps().onDrops!([{ legend: deps().getLegends!()[0], mine: true, row: 'Tyrana' }], '03:51 20 | 76 |'));
    const big = screen.getByTestId('bigdrop');
    expect(big).toHaveTextContent('Dragon');
    expect(big).toHaveTextContent('Run 12');
    expect(screen.getByTestId('leg')).toHaveTextContent('1');
    expect(screen.getByTestId('last')).toHaveTextContent('Dragon');
    expect(screen.queryByTestId('sweep')).toBeNull();
    expect(outcome()).toEqual(byHand);
    expect(saved()).toMatchObject({ leg: 1, last: 'Dragon', lastImg: DRAGON.img, lastRun: 12, lastFight: '03:51 20 | 76 |' });
  });

  it('drop du groupe : le même reflet que le bouton avec « Le groupe », rien de compté', async () => {
    const manual = render(<Overlay demo={false} myKey={null} />);
    await manualDrop(true);
    expect(screen.getByTestId('sweep')).toBeInTheDocument();
    const byHand = outcome();
    manual.unmount();
    localStorage.clear();

    render(<Overlay demo={false} myKey={null} />);
    await vi.waitFor(() => expect(deps().getLegends!()).toHaveLength(1));
    act(() => deps().onDrops!([{ legend: deps().getLegends!()[0], mine: false, row: 'Ombre' }], '01:33 11 | 76 |'));
    expect(screen.getByTestId('sweep')).toBeInTheDocument();
    expect(screen.getByTestId('group-toast')).toHaveTextContent('Dragon');
    expect(screen.queryByTestId('bigdrop')).toBeNull();
    expect(screen.getByTestId('leg')).toHaveTextContent('0');
    expect(outcome()).toEqual(byHand);
  });

  it('le suivi reçoit mes persos (Mon overlay) et la case « Drops auto » se décoche dans le panneau', async () => {
    render(<Overlay demo={false} myKey={null} />);
    expect(deps().getChars!()).toEqual([]);
    fireEvent.click(screen.getByTestId('panel'));
    const box = within(screen.getByRole('form', { name: 'Réglages' })).getByLabelText('Drops auto (fin de combat)');
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(saved()).toMatchObject({ autoDrop: false });
  });
});
