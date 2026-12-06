import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MultiAtelier } from './MultiAtelier';
import type { Images } from '../../lib/api';

const KEY = 'abcdefghijklmnopqrstuvwxyz012345';
const IMAGES: Images = { back: 'https://blob.test/back.png?v=1', front: null, forgeBack: 'https://blob.test/fb.png?v=1', forgeFront: null, chars: [],
  styles: { songes: null, forge: null, multi: 'https://blob.test/style-multi.json?v=1' }, multi: true };

function mockFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.startsWith('https://blob.test/style-multi.json')) return new Response(JSON.stringify({ defaultMode: 'rien', priority: 'forge' }));
    if (url.startsWith('/api/style')) return new Response(JSON.stringify({ url: 'https://blob.test/x', body: init?.body }));
    return new Response('{}', { status: 404 });
  });
}

describe('MultiAtelier', () => {
  it('reprend la bascule enregistrée et enregistre chaque changement sur la clé (o=multi)', async () => {
    const fetch = mockFetch();
    render(<MultiAtelier myKey={KEY} images={IMAGES} error="" onImages={() => {}} />);
    const def = await screen.findByRole('radiogroup', { name: 'Affiché par défaut' });
    expect(within(def).getByRole('radio', { name: 'Rien' })).toHaveAttribute('aria-checked', 'true');
    // ancienne priorité « forge » : devenue l'ordre forge > songes > farm
    const order = screen.getByRole('list', { name: "Si plusieurs sont à l'écran" });
    expect(within(order).getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('Forge'), expect.stringContaining('Songes'), expect.stringContaining('Farm')]);
    vi.useFakeTimers();
    try {
      fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Transition' })).getByRole('radio', { name: 'Glissé' }));
      await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    } finally { vi.useRealTimers(); }
    const saves = fetch.mock.calls.filter(([u]) => String(u) === `/api/style?k=${KEY}&o=multi`);
    expect(saves).toHaveLength(1);
    expect(JSON.parse(String(saves[0][1]!.body)).style).toEqual({ defaultMode: 'rien', order: 'forge,songes,farm', transition: 'glisse', backSec: 6 });
    expect(screen.getByTestId('multi-save')).toHaveTextContent('Enregistré');
  });

  it('défaut Farm et ordre de priorité : boutons monter / descendre, enregistrés en texte', async () => {
    const fetch = mockFetch();
    render(<MultiAtelier myKey={KEY} images={IMAGES} error="" onImages={() => {}} />);
    const def = await screen.findByRole('radiogroup', { name: 'Affiché par défaut' });
    expect(within(def).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Songes', 'Forge', 'Farm', 'Rien']);
    const names = () => within(screen.getByTestId('multi-order')).getAllByRole('listitem').map((li) => li.querySelector('span')!.textContent);
    expect(names()).toEqual(['Forge', 'Songes', 'Farm']);
    expect(screen.getByRole('button', { name: 'Monter Forge' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descendre Farm' })).toBeDisabled();
    vi.useFakeTimers();
    try {
      fireEvent.click(within(def).getByRole('radio', { name: 'Farm' }));
      fireEvent.click(screen.getByRole('button', { name: 'Monter Farm' }));
      fireEvent.click(screen.getByRole('button', { name: 'Monter Farm' }));
      expect(names()).toEqual(['Farm', 'Forge', 'Songes']);
      fireEvent.click(screen.getByRole('button', { name: 'Descendre Forge' }));
      expect(names()).toEqual(['Farm', 'Songes', 'Forge']);
      await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    } finally { vi.useRealTimers(); }
    const saves = fetch.mock.calls.filter(([u]) => String(u) === `/api/style?k=${KEY}&o=multi`);
    expect(saves).toHaveLength(1);
    expect(JSON.parse(String(saves[0][1]!.body)).style).toMatchObject({ defaultMode: 'farm', order: 'farm,songes,forge' });
    fireEvent.click(screen.getByRole('button', { name: 'Bascule par défaut' }));
    expect(names()).toEqual(['Songes', 'Forge', 'Farm']);
  });

  it("un seul aperçu (le multi) : il reçoit l'apparence des trois overlays et l'overlay à montrer", async () => {
    mockFetch();
    render(<MultiAtelier myKey={KEY} images={IMAGES} error="" onImages={() => {}} />);
    const frame = (await screen.findByTitle('Aperçu de mon overlay multi')) as HTMLIFrameElement;
    expect(frame.getAttribute('src')).toBe('/multi?atelier=1');
    expect(screen.queryByTitle('Aperçu de mon overlay')).toBeNull();
    await screen.findAllByRole('radiogroup', { name: 'Police' });
    const post = vi.spyOn(frame.contentWindow!, 'postMessage');
    fireEvent.click(screen.getByRole('tab', { name: 'Apparence Forgemagie' }));
    const sent = post.mock.calls.map(([m]) => m as Record<string, unknown>);
    expect(sent).toContainEqual(expect.objectContaining({ type: 'atelier', kind: 'songes', back: 'https://blob.test/back.png?v=1' }));
    expect(sent).toContainEqual(expect.objectContaining({ type: 'atelier', kind: 'forge', back: 'https://blob.test/fb.png?v=1' }));
    expect(sent.at(-1)).toMatchObject({ type: 'atelier-multi', show: 'forge', style: expect.objectContaining({ defaultMode: 'rien' }) });
    expect(sent).toContainEqual(expect.objectContaining({ type: 'atelier', kind: 'farm' }));
    post.mockClear();
    fireEvent.click(within(screen.getByRole('radiogroup', { name: "Overlay montré dans l'aperçu" })).getByRole('radio', { name: 'Farm' }));
    expect(post.mock.calls.map(([m]) => m).at(-1)).toMatchObject({ type: 'atelier-multi', show: 'farm' });
    fireEvent.click(screen.getByRole('tab', { name: 'Apparence Farm' }));
    expect(screen.getByRole('tab', { name: 'Apparence Farm' })).toHaveAttribute('aria-selected', 'true');
  });
});
