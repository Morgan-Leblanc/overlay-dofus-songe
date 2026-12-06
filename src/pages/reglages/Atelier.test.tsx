import { act, fireEvent, render, screen } from '@testing-library/react';
import { Atelier } from './Atelier';
import type { Images } from '../../lib/api';
import { FARM_DISPLAY } from '../../lib/style';

const KEY = 'abcdefghijklmnopqrstuvwxyz012345';
const IMAGES: Images = { back: null, front: null, forgeBack: 'https://blob.test/b.png?v=1', forgeFront: null, chars: [],
  styles: { songes: null, forge: 'https://blob.test/style-forge.json?v=1' } };

function mockFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.startsWith('https://blob.test/style-forge.json')) return new Response(JSON.stringify({ title: 'Ma forge', theme: 'nuit' }));
    if (url.startsWith('/api/style')) return new Response(JSON.stringify({ url: 'https://blob.test/x', body: init?.body }));
    return new Response('{}', { status: 404 });
  });
}

describe('Atelier', () => {
  it("reprend l'apparence enregistrée, et enregistre chaque changement un instant après", async () => {
    const fetch = mockFetch();
    render(<Atelier kind="forge" myKey={KEY} images={IMAGES} error="" onImages={() => {}} />);
    expect(await screen.findByDisplayValue('Ma forge')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Nuit' })).toHaveAttribute('aria-checked', 'true');
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole('radio', { name: 'Bungee' }));
      fireEvent.change(screen.getByLabelText('Couleur : Exos'), { target: { value: '#ff00aa' } });
      expect(screen.getByTestId('atelier-save')).toHaveTextContent('Enregistrement…');
      await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    } finally { vi.useRealTimers(); }
    const saves = fetch.mock.calls.filter(([u]) => String(u).startsWith('/api/style'));
    expect(saves).toHaveLength(1);
    expect(String(saves[0][0])).toBe(`/api/style?k=${KEY}&o=forge`);
    expect(JSON.parse(String(saves[0][1]!.body)).style).toMatchObject({ font: 'bungee', exoColor: '#ff00aa', title: 'Ma forge', theme: 'nuit' });
    expect(screen.getByTestId('atelier-save')).toHaveTextContent('Enregistré');
  });

  it("montre l'overlay en direct : l'aperçu reçoit l'apparence et les images", async () => {
    mockFetch();
    render(<Atelier kind="forge" myKey={KEY} images={IMAGES} error="" onImages={() => {}} />);
    const frame = (await screen.findByTitle('Aperçu de mon overlay')) as HTMLIFrameElement;
    expect(frame.getAttribute('src')).toBe('/forge?demo=1&atelier=1');
    const post = vi.spyOn(frame.contentWindow!, 'postMessage');
    fireEvent.change(screen.getByLabelText('Titre'), { target: { value: 'Forge live' } });
    expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'atelier', back: 'https://blob.test/b.png?v=1', style: expect.objectContaining({ title: 'Forge live' }) }), location.origin);
  });

  it('Songes : pas de thème, mais les couleurs des difficultés', async () => {
    mockFetch();
    render(<Atelier kind="songes" myKey={KEY} images={{ ...IMAGES, styles: { songes: null, forge: null } }} error="" onImages={() => {}} />);
    expect(await screen.findByLabelText('Couleur : Cauchemar')).toHaveValue('#ff4f6d');
    expect(screen.queryByRole('radio', { name: 'Nuit' })).toBeNull();
    expect(screen.getByTitle('Aperçu de mon overlay').getAttribute('src')).toBe('/overlay?demo=1&atelier=1');
  });

  it('Farm : pas d’images, thème, disposition liste/grille, objectif affichable ; enregistré sous o=farm', async () => {
    const fetch = mockFetch();
    render(<Atelier kind="farm" myKey={KEY} images={{ ...IMAGES, styles: { songes: null, forge: null } }} error="" onImages={() => {}} />);
    expect(await screen.findByRole('radio', { name: 'Liste' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByTestId('slot-back')).toBeNull();
    expect(screen.getByRole('radio', { name: 'Nuit' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTitle('Aperçu de mon overlay').getAttribute('src')).toBe('/farm?demo=1&atelier=1');
    expect(screen.getByLabelText('Vitrine des items')).not.toBeChecked();
    // les mêmes cases que le panneau d'OBS (FARM_DISPLAY), dont la mise en valeur du drop, cochée par défaut
    for (const [, label] of FARM_DISPLAY) expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.getByLabelText("Mettre en valeur l'item qui drop")).toBeChecked();
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole('radio', { name: 'Grille' }));
      fireEvent.click(screen.getByLabelText('Objectif'));
      fireEvent.click(screen.getByLabelText('Vitrine des items'));
      fireEvent.click(screen.getByLabelText("Mettre en valeur l'item qui drop"));
      await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    } finally { vi.useRealTimers(); }
    const saves = fetch.mock.calls.filter(([u]) => String(u).startsWith('/api/style'));
    expect(String(saves[0][0])).toBe(`/api/style?k=${KEY}&o=farm`);
    expect(JSON.parse(String(saves[0][1]!.body)).style).toMatchObject({ layout: 'grille', showGoal: false, vitrine: true, highlight: false, title: 'Farm' });
  });
});
