import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Farm } from '../Farm';
import { Vitrine } from './Vitrine';
import { STORAGE_KEY, type FarmItem } from '../model';
import { FARM_DISPLAY, farmStyle } from '../../lib/style';
import { mockApi } from '../../test/http';

const KEY = 'k'.repeat(30);
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
const item = (id: number, name: string, img = `/i/${id}.png`, lastGain: FarmItem['lastGain'] = null): FarmItem =>
  ({ id, name, level: 1, img, cat: 'res', count: 3, goal: 0, lastGain });
const seed = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: [item(1, 'Blé'), item(2, 'Ortie')] }));
const openPanel = () => { fireEvent.click(screen.getByTestId('farm-card')); return screen.getByRole('form', { name: 'Réglages' }); };
const rows = () => screen.getAllByTestId('farm-item');

describe('Farm : cases d’affichage du panneau OBS', () => {
  it('les mêmes cases que l’atelier, dont « Vitrine des items » et « Mettre en valeur l’item qui drop » (cochée par défaut)', () => {
    seed();
    render(<Farm demo={false} />);
    const group = within(openPanel()).getByRole('group', { name: 'Affichage' });
    const labels = within(group).getAllByRole('checkbox').map((c) => c.closest('label')!.textContent!.trim());
    expect(labels).toEqual(FARM_DISPLAY.map(([, l]) => l));
    expect(labels).toEqual(expect.arrayContaining(['Vitrine des items', "Mettre en valeur l'item qui drop", 'Animations', 'Objectif']));
    expect(within(group).getByLabelText('Vitrine des items')).not.toBeChecked();
    expect(within(group).getByLabelText("Mettre en valeur l'item qui drop")).toBeChecked();
    expect(farmStyle(null).highlight).toBe(true);
  });

  it('sans clé : appliquée tout de suite et gardée dans OBS (retrouvée au rechargement)', () => {
    seed();
    const { unmount } = render(<Farm demo={false} />);
    const form = openPanel();
    expect(screen.queryByTestId('vitrine')).toBeNull();
    fireEvent.click(within(form).getByLabelText('Vitrine des items'));
    expect(screen.getByTestId('vitrine')).toBeInTheDocument();
    fireEvent.click(within(form).getByLabelText('Icônes'));
    expect(saved().display).toEqual({ vitrine: true, showIcons: false });
    expect(saved().items).toHaveLength(2);
    unmount();
    render(<Farm demo={false} />);
    expect(screen.getByTestId('vitrine')).toBeInTheDocument();
    expect(rows()[0].querySelector('.ic')).toBeNull();
  });

  it('avec ma clé : enregistrée dans l’apparence Farm de la clé, en gardant les autres champs du fichier', async () => {
    seed();
    const calls = mockApi({
      'GET /api/images': { back: null, front: null, chars: [], styles: { songes: null, forge: null, farm: 'https://blob/farm.json?v=1' } },
      'GET https://blob/farm.json': { title: 'Mon farm', theme: 'parchemin', accentColor: '#ff0000', vitrine: false, autre: 'gardé' },
      'POST /api/style': { url: 'https://blob/farm.json?v=2' },
    });
    render(<Farm demo={false} myKey={KEY} />);
    await vi.waitFor(() => expect(screen.getByTestId('farm-title')).toHaveTextContent('Mon farm'));
    const form = openPanel();
    fireEvent.click(within(form).getByLabelText('Vitrine des items'));
    expect(screen.getByTestId('vitrine')).toBeInTheDocument();
    fireEvent.click(within(form).getByLabelText("Mettre en valeur l'item qui drop"));
    const posts = calls.filter((c) => c.method === 'POST' && c.url.startsWith('/api/style'));
    expect(posts).toHaveLength(2);
    expect(posts[0].url).toBe(`/api/style?k=${KEY}&o=farm`);
    expect(posts[1].body).toEqual({ style: { title: 'Mon farm', theme: 'parchemin', accentColor: '#ff0000', autre: 'gardé', vitrine: true, highlight: false } });
    expect(saved().display ?? {}).toEqual({});   // rien dans OBS : c'est la clé qui garde l'apparence
  });

  it('avec ma clé, si l’enregistrement échoue : la case reste appliquée et gardée dans OBS', async () => {
    seed();
    mockApi({
      'GET /api/images': { back: null, front: null, chars: [], styles: { songes: null, forge: null, farm: null } },
      'POST /api/style': { status: 500, body: { error: 'non' } },
    });
    render(<Farm demo={false} myKey={KEY} />);
    const form = openPanel();
    await act(async () => { fireEvent.click(within(form).getByLabelText('Vitrine des items')); });
    await vi.waitFor(() => expect(saved().display).toEqual({ vitrine: true }));
    expect(screen.getByTestId('vitrine')).toBeInTheDocument();
  });

  it('pas de cases d’affichage dans le dock (elles se cochent dans la source)', () => {
    seed();
    render(<Farm demo={false} dock />);
    expect(screen.queryByRole('group', { name: 'Affichage' })).toBeNull();
  });
});

describe('Farm : mise en valeur de l’item qui drop', () => {
  it('un gain éclaire sa ligne (à sa place) et le met au centre de la vitrine, puis tout revient au calme', () => {
    vi.useFakeTimers();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: [item(1, 'Blé'), item(2, 'Ortie')], display: { vitrine: true } }));
    render(<Farm demo={false} />);
    const hero = () => screen.getByTestId('vitrine').querySelector('.v-slot.hero img')!.getAttribute('src');
    expect(hero()).toBe('/i/1.png');
    const form = openPanel();
    act(() => { vi.advanceTimersByTime(100); });   // un gain arrivé après l'ouverture de la source
    act(() => { fireEvent.click(within(form).getByRole('button', { name: 'Ajouter 1 Ortie' })); });
    expect(rows().map((r) => r.className.includes('lit'))).toEqual([false, true]);
    expect(rows()[1]).toHaveTextContent('Ortie');   // la ligne ne bouge pas
    expect(hero()).toBe('/i/2.png');
    act(() => { vi.advanceTimersByTime(9000); });
    expect(rows().some((r) => r.className.includes('lit'))).toBe(false);
    expect(hero()).toBe('/i/1.png');
  });

  it('sans vitrine : seule la ligne s’éclaire ; option décochée : rien', () => {
    seed();
    render(<Farm demo={false} />);
    const form = openPanel();
    fireEvent.click(within(form).getByRole('button', { name: 'Ajouter 1 Blé' }));
    expect(screen.queryByTestId('vitrine')).toBeNull();
    expect(rows()[0]).toHaveClass('lit');
    fireEvent.click(within(form).getByLabelText("Mettre en valeur l'item qui drop"));
    expect(rows()[0]).not.toHaveClass('lit');
  });

  it('butin de fin de combat (plusieurs items au même instant) : tous éclairés, le plus gros au centre de la vitrine', () => {
    const at = Date.now() + 1000;
    const items = [item(1, 'Blé', '/i/1.png', { n: 2, at }), item(2, 'Ortie', '/i/2.png'), item(3, 'Lin', '/i/3.png', { n: 5, at })];
    render(<Vitrine items={items} theme="nuit" fx since={0} lit={[1, 3]} hero={3} />);
    const slots = screen.getAllByTestId('vitrine-slot');
    expect(slots[0]).toHaveClass('hero');
    expect(slots[0].querySelector('img')).toHaveAttribute('src', '/i/3.png');
    expect(slots.filter((s) => s.classList.contains('lit')).map((s) => s.querySelector('img')!.getAttribute('src')).sort()).toEqual(['/i/1.png', '/i/3.png']);
  });
});
