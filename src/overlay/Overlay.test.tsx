import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Overlay } from './Overlay';
import { STORAGE_KEY } from './model';
import { LEGENDS_URL } from './legends';

const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');

/** fetch simulé : DofusDB et /api/images. */
function mockFetch(routes: Record<string, unknown> = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    const hit = Object.keys(routes).find((k) => url.startsWith(k));
    if (!hit) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(routes[hit]), { status: 200 });
  });
}
const DOFUSDB = { [LEGENDS_URL]: { data: [{ name: { fr: 'Légende du Dragon' }, img: 'https://img/dragon.png' }, { name: { fr: 'Sans image' } }] } };

function open() {
  fireEvent.click(screen.getByTestId('panel'));
  return screen.getByRole('form', { name: 'Réglages' });
}

describe('Overlay', () => {
  beforeEach(() => { mockFetch(DOFUSDB); });

  it("reprend l'état sauvegardé par l'ancienne version", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ room: 12, diff: 'Rêve', level: 3, runs: 7 }));
    render(<Overlay demo={false} myKey={null} />);
    expect(screen.getByTestId('room')).toHaveTextContent('12');
    expect(screen.getByTestId('diff')).toHaveTextContent('Rêve III');
    expect(screen.getByTestId('runs')).toHaveTextContent('7');
  });

  it('ouvre et ferme le panneau de réglages', async () => {
    render(<Overlay demo={false} myKey={null} />);
    expect(screen.queryByRole('form')).toBeNull();
    const form = open();
    expect(within(form).getByTestId('auto-state')).toHaveTextContent('Suivi auto : en attente…');
    await userEvent.click(within(form).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('les boutons rapides modifient le compteur et le sauvegardent', async () => {
    render(<Overlay demo={false} myKey={null} />);
    const form = open();
    const click = (name: string) => userEvent.click(within(form).getByRole('button', { name }));
    await click('Salle suivante');
    await click('Salle suivante');
    await click('Salle −1');
    await click('+1 légende');
    await click('+1 coffre');
    expect(screen.getByTestId('room')).toHaveTextContent('2');
    expect(screen.getByTestId('leg')).toHaveTextContent('1');
    expect(screen.getByTestId('chests')).toHaveTextContent('1');
    expect(saved()).toEqual({ room: 2, leg: 1, chests: 1 });
  });

  it('« Nouvelle run » repart en salle 1 et compte la run', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ room: 14, runs: 2 }));
    render(<Overlay demo={false} myKey={null} />);
    await userEvent.click(within(open()).getByRole('button', { name: 'Nouvelle run' }));
    expect(screen.getByTestId('room')).toHaveTextContent('1');
    expect(screen.getByTestId('runs')).toHaveTextContent('3');
    expect(screen.getByTestId('runs').closest('.cell')).toHaveClass('flash');
  });

  it('borne la salle à 26 même en tapant plus', async () => {
    render(<Overlay demo={false} myKey={null} />);
    const room = within(open()).getByLabelText('Salle');
    await userEvent.clear(room);
    await userEvent.type(room, '40');
    expect(screen.getByTestId('room')).toHaveTextContent('26');
  });

  it('changer la difficulté ramène le niveau dans ses bornes', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ diff: 'Paradoxe', level: 4 }));
    render(<Overlay demo={false} myKey={null} />);
    const form = open();
    await userEvent.click(within(form).getByLabelText('Difficulté'));
    await userEvent.click(within(form).getByRole('option', { name: 'Cauchemar' }));
    expect(screen.getByTestId('diff')).toHaveTextContent('Cauchemar III');
    expect(document.documentElement.style.getPropertyValue('--c')).toBe('#ff4f6d');
  });

  it('valide un drop choisi dans la liste DofusDB', async () => {
    render(<Overlay demo={false} myKey={null} />);
    const form = open();
    const pick = within(form).getByLabelText('Légende droppée');
    await vi.waitFor(() => expect(within(form).getByRole('option', { name: 'Légende du Dragon', hidden: true })).toBeInTheDocument());
    expect(within(form).queryByRole('option', { name: 'Sans image', hidden: true })).toBeNull();
    await userEvent.click(pick);
    await userEvent.click(within(form).getByRole('option', { name: 'Légende du Dragon' }));
    await userEvent.click(within(form).getByRole('button', { name: 'Valider le drop' }));
    expect(screen.getByTestId('last')).toHaveTextContent('Dragon');
    expect(screen.getByTestId('leg')).toHaveTextContent('1');
    expect(saved()).toMatchObject({ last: 'Dragon', lastImg: 'https://img/dragon.png', leg: 1 });
    expect(pick).toHaveTextContent('Choisir une légende…');
  });

  async function dropAs(who: string | null) {
    const form = open();
    await vi.waitFor(() => expect(within(form).getByRole('option', { name: 'Légende du Dragon', hidden: true })).toBeInTheDocument());
    await userEvent.click(within(form).getByLabelText('Légende droppée'));
    await userEvent.click(within(form).getByRole('option', { name: 'Légende du Dragon' }));
    if (who) {
      await userEvent.click(within(form).getByLabelText("Qui l'a eue"));
      await userEvent.click(within(form).getByRole('option', { name: who }));
    }
    await userEvent.click(within(form).getByRole('button', { name: 'Valider le drop' }));
  }

  it('mon drop : la légende apparaît en grand avec sa run, puis disparaît', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ runs: 12 }));
    render(<Overlay demo={false} myKey={null} />);
    await dropAs(null);
    const big = screen.getByTestId('bigdrop');
    expect(big).toHaveTextContent('Dragon');
    expect(big).toHaveTextContent('Run 12');
    expect(screen.queryByTestId('sweep')).toBeNull();
    await vi.waitFor(() => expect(screen.queryByTestId('bigdrop')).toBeNull(), { timeout: 6000 });
    expect(screen.getByTestId('last-run')).toHaveTextContent('Run 12');
  }, 10000);

  it('drop du groupe : reflet et bandeau, mais rien de compté ni dans Dernier drop', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ last: 'Ombre', lastRun: 3, leg: 2 }));
    render(<Overlay demo={false} myKey={null} />);
    await dropAs('Le groupe');
    expect(screen.getByTestId('sweep')).toBeInTheDocument();
    expect(screen.getByTestId('group-toast')).toHaveTextContent('Dragon');
    expect(screen.queryByTestId('bigdrop')).toBeNull();
    expect(screen.getByTestId('leg')).toHaveTextContent('2');
    expect(screen.getByTestId('last')).toHaveTextContent('Ombre');
    expect(screen.getByTestId('last-run')).toHaveTextContent('Run 3');
  });

  it('mes persos : listés dans le panneau, ajout enregistré sur ma clé, et proposés comme « qui l’a eue »', async () => {
    const fetch = mockFetch({ ...DOFUSDB, '/api/images?k=cle': { back: null, front: null, chars: ['Ombre'] }, '/api/chars?k=cle': { chars: ['Ombre', 'Iop-Malin'] } });
    render(<Overlay demo={false} myKey="cle" />);
    const form = open();
    await vi.waitFor(() => expect(within(form).getByLabelText('Perso 1')).toHaveValue('Ombre'));
    await userEvent.type(within(form).getByPlaceholderText('Nom du perso'), 'Iop-Malin{Enter}');
    await vi.waitFor(() => expect(within(form).getByLabelText('Perso 2')).toHaveValue('Iop-Malin'));
    const post = fetch.mock.calls.find(([u]) => String(u).startsWith('/api/chars'))!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({ chars: ['Ombre', 'Iop-Malin'] });
    await userEvent.click(within(form).getByLabelText("Qui l'a eue"));
    expect(within(form).getByRole('option', { name: 'Iop-Malin' })).toBeInTheDocument();
    expect(within(form).getByRole('option', { name: 'Le groupe' })).toBeInTheDocument();
  });

  it('sans adresse personnelle, les persos ne peuvent pas être enregistrés : on le dit', async () => {
    render(<Overlay demo={false} myKey={null} />);
    const form = open();
    await userEvent.type(within(form).getByPlaceholderText('Nom du perso'), 'Ombre{Enter}');
    expect(await within(form).findByRole('status')).toHaveTextContent(/adresse personnelle/);
    expect(within(form).queryByLabelText('Perso 1')).toBeNull();
  });

  it("Interagir : couleurs et taille restent dans l'atelier, mais les cases d'affichage se cochent ici", async () => {
    const user = userEvent.setup();
    render(<Overlay demo={false} myKey={null} />);
    const form = open();
    expect(within(form).queryByLabelText('Taille (%)')).toBeNull();
    expect(within(form).getByText(/dans l'atelier du site/)).toBeInTheDocument();
    await user.click(within(form).getByLabelText('Coffres'));
    expect(screen.getByTestId('panel')).toHaveClass('hide-chests');
    expect(saved()).toMatchObject({ showChests: false });   // sans clé : gardé dans OBS
  });

  it("avec ma clé, une case cochée dans OBS est enregistrée dans l'apparence de l'atelier (sans perdre le reste)", async () => {
    const KEY = 'k'.repeat(30);
    vi.restoreAllMocks();
    const fetch = mockFetch({ ...DOFUSDB, '/api/images': { back: null, front: null, chars: [], styles: { songes: 'https://blob/style.json?v=1', forge: null } },
      'https://blob/style.json': { showLeg: false, accentColor: '#ff0000' }, '/api/style': { url: 'x' } });
    const user = userEvent.setup();
    render(<Overlay demo={false} myKey={KEY} />);
    await vi.waitFor(() => expect(screen.getByTestId('panel')).toHaveClass('hide-leg'));
    await user.click(screen.getByTestId('panel'));
    await user.click(screen.getByLabelText('Légendes'));
    expect(screen.getByTestId('panel')).not.toHaveClass('hide-leg');
    const post = fetch.mock.calls.find(([u]) => String(u).startsWith('/api/style'))!;
    expect(String(post[0])).toContain('o=songes');
    expect(JSON.parse(String((post[1] as RequestInit).body))).toEqual({ style: { showLeg: true, accentColor: '#ff0000' } });
  });

  it("les anciens réglages d'apparence gardés dans OBS s'appliquent tant que l'atelier n'a rien enregistré", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ showChests: false }));
    render(<Overlay demo={false} myKey={null} />);
    expect(screen.getByTestId('panel')).toHaveClass('hide-chests');
  });

  it("applique l'apparence enregistrée dans l'atelier (?k=) : cases, couleurs, police", async () => {
    const KEY = 'k'.repeat(30);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ showChests: false }));
    vi.restoreAllMocks();
    mockFetch({ ...DOFUSDB, '/api/images': { back: null, front: null, chars: [], styles: { songes: 'https://blob/style.json?v=1', forge: null } },
      'https://blob/style.json': { showChests: true, showLeg: false, accentColor: '#ff0000', font: 'bungee' } });
    render(<Overlay demo={false} myKey={KEY} />);
    await vi.waitFor(() => expect(screen.getByTestId('panel')).toHaveClass('hide-leg'));
    expect(screen.getByTestId('panel')).not.toHaveClass('hide-chests');
    const wrap = screen.getByTestId('wrap');
    expect(wrap.style.getPropertyValue('--d')).toBe('#ff0000');
    expect(wrap.style.fontFamily).toContain('Bungee');
    expect(document.getElementById('u-font-bungee')).toHaveAttribute('href', expect.stringContaining('Bungee'));
  });

  it('« Seulement en songe » se coche dans les réglages et se sauvegarde, sans cacher le compteur tant que le suivi ne lit rien', async () => {
    const user = userEvent.setup();
    render(<Overlay demo={false} myKey={null} />);
    await user.click(screen.getByTestId('panel'));
    await user.click(screen.getByLabelText('Seulement en songe'));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ onlySongs: true });
    expect(screen.getByTestId('wrap')).not.toHaveClass('away');
  });

  it('« Réinitialiser » remet tout par défaut et vide la sauvegarde', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ room: 9, leg: 4 }));
    render(<Overlay demo={false} myKey={null} />);
    await userEvent.click(within(open()).getByRole('button', { name: 'Réinitialiser' }));
    expect(screen.getByTestId('room')).toHaveTextContent('1');
    expect(screen.getByTestId('leg')).toHaveTextContent('0');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("window.setRoom pilote la salle depuis la console", () => {
    render(<Overlay demo={false} myKey={null} />);
    act(() => { (window as unknown as { setRoom: (n: number) => void }).setRoom(15); });
    expect(screen.getByTestId('room')).toHaveTextContent('15');
  });

  it('affiche les images envoyées depuis Mon overlay', async () => {
    vi.restoreAllMocks();
    const fetch = mockFetch({ ...DOFUSDB, '/api/images?k=cle': { back: 'https://blob/back.png', front: 'https://blob/front.png', chars: ['Perso'] } });
    const { container } = render(<Overlay demo={false} myKey="cle" />);
    await vi.waitFor(() => expect(container.querySelector('img.drac:not(.front)')).toHaveAttribute('src', 'https://blob/back.png'));
    expect(container.querySelector('img.drac.front')).toHaveAttribute('src', 'https://blob/front.png');
    expect(fetch).toHaveBeenCalledWith('/api/images?k=cle', { cache: 'no-store' });
    expect(screen.getByTestId('wrap')).not.toHaveClass('has-drac');
    fireEvent.load(container.querySelector('img.drac:not(.front)')!);
    expect(screen.getByTestId('wrap')).toHaveClass('has-drac');
  });

  it("sans clé : l'image « draconiros.png » et ses griffes", () => {
    const { container } = render(<Overlay demo={false} myKey={null} />);
    expect(container.querySelector('img.drac:not(.front)')).toHaveAttribute('src', 'draconiros.png');
    expect(container.querySelector('img.drac.front')).toHaveAttribute('src', 'draconiros-griffes.png');
  });

  it('la légende tenue apparaît en « pop » pour un nouveau drop seulement', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lastImg: 'a.png', clawLeg: true }));
    render(<Overlay demo={false} myKey={null} />);
    const held = () => screen.getByTestId('held');
    fireEvent.load(held().querySelector('img')!);
    expect(held()).toHaveClass('has');
    expect(held()).not.toHaveClass('pop');
    act(() => { fireEvent.click(screen.getByTestId('panel')); });
    fireEvent.change(screen.getByLabelText('Son image'), { target: { value: 'b.png' } });
    fireEvent.load(held().querySelector('img')!);
    expect(held()).toHaveClass('has', 'pop');
  });
});

describe('Overlay en démo', () => {
  beforeEach(() => { mockFetch(); });

  it("avance tout seul, sans réglages ni sauvegarde ni appel à DofusDB", () => {
    vi.useFakeTimers();
    const fetch = vi.mocked(globalThis.fetch);
    render(<Overlay demo myKey={null} />);
    expect(screen.getByTestId('room')).toHaveTextContent('1');
    expect(screen.getByTestId('diff')).toHaveTextContent('Paradoxe II');
    act(() => { vi.advanceTimersByTime(1500 * 3); });
    expect(screen.getByTestId('room')).toHaveTextContent('4');
    fireEvent.click(screen.getByTestId('panel'));
    expect(screen.queryByRole('form')).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
