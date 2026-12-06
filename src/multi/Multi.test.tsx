import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Multi } from './Multi';
import { SharedLoop } from './sharedLoop';
import { ObsClient } from '../overlay/obs';
import { createFakeSocket } from '../test/fakeObs';
import { STORAGE_KEY as FORGE_KEY } from '../forge/model';
import { STORAGE_KEY as SONGES_KEY } from '../overlay/model';

const loop = () => new SharedLoop({ createClient: (o) => new ObsClient({ ...o, createSocket: createFakeSocket }), loadOcr: async () => ({ recognize: async () => '' }) });
const visible = (id: string) => !screen.getByTestId(id).classList.contains('off');

describe('Multi', () => {
  it('les trois overlays sont là ; sans suivi actif, le compteur des Songes est affiché', () => {
    render(<Multi myKey={null} shared={loop()} />);
    expect(visible('multi-songes')).toBe(true);
    expect(visible('multi-forge')).toBe(false);
    expect(visible('multi-farm')).toBe(false);
    expect(screen.getByTestId('multi-farm')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('forge-card')).toBeInTheDocument();
    expect(screen.getByTestId('farm-card')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Overlay affiché' });
    expect(within(nav).getAllByRole('button').map((b) => b.textContent)).toEqual(['Auto', 'Songes', 'Forge', 'Farm']);
  });

  it('le sélecteur force le farm', () => {
    render(<Multi myKey={null} shared={loop()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Farm' }));
    expect(visible('multi-farm')).toBe(true);
    expect(visible('multi-songes')).toBe(false);
    expect(visible('multi-forge')).toBe(false);
    expect(screen.getByRole('button', { name: 'Farm' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('farm : montré après un gain, puis retour au défaut une fois le délai passé sans gain ; les Songes passent devant', () => {
    vi.useFakeTimers();
    const shared = loop();
    const seen: Record<string, number> = { songes: 0, forge: 0, farm: 0 };
    vi.spyOn(shared, 'tick').mockResolvedValue();
    vi.spyOn(shared, 'loopSnapshot').mockReturnValue({ connected: true, ocrReady: true, error: '', sources: [], source: '', activeSince: 1 });
    vi.spyOn(shared, 'seenAt').mockImplementation((n) => seen[n] ?? 0);
    render(<Multi myKey={null} shared={shared} />);
    seen.farm = Date.now();
    act(() => { vi.advanceTimersByTime(2100); });
    expect(visible('multi-farm')).toBe(true);
    seen.songes = seen.farm = Date.now();   // donjon à l'écran pendant le farm : l'ordre par défaut met les Songes devant
    act(() => { vi.advanceTimersByTime(2000); });
    expect(visible('multi-songes')).toBe(true);
    seen.songes = 0;
    act(() => { vi.advanceTimersByTime(2000); });
    expect(visible('multi-farm')).toBe(true);    // dernier gain il y a 4 s < 6 s
    act(() => { vi.advanceTimersByTime(2000); });
    expect(visible('multi-farm')).toBe(true);    // 6 s - un rien
    act(() => { vi.advanceTimersByTime(2000); });
    expect(visible('multi-farm')).toBe(false);   // 8 s sans gain : retour au défaut
    expect(visible('multi-songes')).toBe(true);
    vi.useRealTimers();
  });

  it('le panneau du farm ouvert garde le farm à l’écran', () => {
    vi.useFakeTimers();
    const shared = loop();
    let farmSeen = 0;
    vi.spyOn(shared, 'tick').mockResolvedValue();
    vi.spyOn(shared, 'loopSnapshot').mockReturnValue({ connected: true, ocrReady: true, error: '', sources: [], source: '', activeSince: 1 });
    vi.spyOn(shared, 'seenAt').mockImplementation((n) => (n === 'farm' ? farmSeen : 0));
    render(<Multi myKey={null} shared={shared} />);
    farmSeen = Date.now();
    act(() => { vi.advanceTimersByTime(2100); });
    fireEvent.click(screen.getByTestId('farm-card'));
    farmSeen = 0;
    act(() => { vi.advanceTimersByTime(8000); });
    expect(visible('multi-farm')).toBe(true);
    vi.useRealTimers();
  });

  it('le sélecteur force la forge, puis revient en Auto', () => {
    render(<Multi myKey={null} shared={loop()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forge' }));
    expect(visible('multi-forge')).toBe(true);
    expect(visible('multi-songes')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Auto' }));
    expect(visible('multi-songes')).toBe(true);
  });

  it('bascule sur la forge quand sa fenêtre est lue, et reste dessus tant que son panneau est ouvert', () => {
    vi.useFakeTimers();
    const shared = loop();
    let forgeSeen = 0;
    vi.spyOn(shared, 'tick').mockResolvedValue();
    vi.spyOn(shared, 'loopSnapshot').mockReturnValue({ connected: true, ocrReady: true, error: '', sources: [], source: '', activeSince: 1 });
    vi.spyOn(shared, 'seenAt').mockImplementation((n) => (n === 'forge' ? forgeSeen : 0));
    render(<Multi myKey={null} shared={shared} />);
    forgeSeen = Date.now();
    act(() => { vi.advanceTimersByTime(2100); });
    expect(visible('multi-forge')).toBe(true);
    fireEvent.click(screen.getByTestId('forge-card'));
    forgeSeen = 0;
    act(() => { vi.advanceTimersByTime(2100); });
    expect(visible('multi-forge')).toBe(true);   // panneau ouvert : on ne bascule pas
    vi.useRealTimers();
  });

  it('la connexion OBS saisie dans un panneau est recopiée dans l’autre', () => {
    vi.useFakeTimers();
    localStorage.setItem(FORGE_KEY, JSON.stringify({ obsPass: 'secret-forge' }));
    const shared = loop();
    render(<Multi myKey={null} shared={shared} />);
    act(() => { vi.advanceTimersByTime(600); });
    expect(shared.current()?.obsPass).toBe('secret-forge');
    expect(JSON.parse(localStorage.getItem(SONGES_KEY) || '{}').obsPass).toBe('secret-forge');
    vi.useRealTimers();
  });
});

describe('Multi : réglages de la page Mon overlay', () => {
  it('« Rien » par défaut : la source est vide quand aucun écran n’est lu', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/images')) return new Response(JSON.stringify({ back: null, front: null, chars: [], styles: { songes: null, forge: null, multi: 'https://blob.test/m.json' } }));
      if (url.startsWith('https://blob.test/m.json')) return new Response(JSON.stringify({ defaultMode: 'rien', transition: 'aucune' }));
      return new Response('{}', { status: 404 });
    });
    const shared = loop();
    vi.spyOn(shared, 'tick').mockResolvedValue();
    vi.spyOn(shared, 'loopSnapshot').mockReturnValue({ connected: true, ocrReady: true, error: '', sources: [], source: '', activeSince: 1 });
    vi.spyOn(shared, 'seenAt').mockReturnValue(0);
    const { container } = render(<Multi myKey="abcdefghijklmnopqrstuvwxyz012345" shared={shared} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(container.firstElementChild).toHaveClass('t-aucune');
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(visible('multi-songes')).toBe(false);
    expect(visible('multi-forge')).toBe(false);
    vi.useRealTimers();
  });

  it('ordre enregistré farm > forge > songes : le farm passe devant la forge', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/images')) return new Response(JSON.stringify({ back: null, front: null, chars: [], styles: { songes: null, forge: null, multi: 'https://blob.test/m.json', farm: null } }));
      if (url.startsWith('https://blob.test/m.json')) return new Response(JSON.stringify({ order: 'farm,forge,songes' }));
      return new Response('{}', { status: 404 });
    });
    const shared = loop();
    vi.spyOn(shared, 'tick').mockResolvedValue();
    vi.spyOn(shared, 'loopSnapshot').mockReturnValue({ connected: true, ocrReady: true, error: '', sources: [], source: '', activeSince: 1 });
    vi.spyOn(shared, 'seenAt').mockImplementation((n) => (n === 'songes' ? 0 : Date.now()));
    render(<Multi myKey="abcdefghijklmnopqrstuvwxyz012345" shared={shared} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(visible('multi-farm')).toBe(true);
    vi.useRealTimers();
  });

  it("aperçu de l'atelier : il montre l'overlay demandé par la page, sans sélecteur ni OBS", () => {
    window.history.replaceState(null, '', '/multi?atelier=1');
    const shared = loop();
    const tick = vi.spyOn(shared, 'tick');
    render(<Multi myKey={null} shared={shared} />);
    act(() => { window.dispatchEvent(new MessageEvent('message', { origin: location.origin, data: { type: 'atelier-multi', style: { transition: 'glisse' }, show: 'forge' } })); });
    expect(visible('multi-forge')).toBe(true);
    expect(screen.queryByRole('navigation', { name: 'Overlay affiché' })).toBeNull();
    expect(tick).not.toHaveBeenCalled();
    act(() => { window.dispatchEvent(new MessageEvent('message', { origin: location.origin, data: { type: 'atelier-multi', style: {}, show: 'farm' } })); });
    expect(visible('multi-farm')).toBe(true);
    expect(visible('multi-forge')).toBe(false);
    expect(screen.getAllByTestId('farm-item').length).toBeGreaterThan(0);   // le farm de démo
    window.history.replaceState(null, '', '/');
  });
});
