import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Reglages } from './Reglages';
import { mockApi } from '../../test/http';
import { KEY_STORAGE } from '../../lib/overlayKey';

const KEY = 'abcdefghijklmnopqrstuvwxyz012345';
const OTHER = 'ZYXWVUTSRQPONMLKJIHGFEDCBA987654';
const NO_ONE = { providers: { discord: true, google: false }, user: null };
const IMAGES = { back: null, front: null, chars: [] as string[] };
const at = (url: string) => window.history.replaceState(null, '', url);

beforeEach(() => at('/reglages'));

describe('Mon overlay, sans clé', () => {
  it('propose de créer un overlay et de se connecter', async () => {
    mockApi({ 'GET /api/me': NO_ONE });
    render(<Reglages />);
    expect(await screen.findByRole('button', { name: 'Créer mon overlay' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continuer avec Discord' })).toHaveAttribute('href', '/api/auth/discord');
    expect(screen.queryByRole('link', { name: 'Continuer avec Google' })).toBeNull();
  });

  it('crée une clé, la garde et la met dans l’adresse', async () => {
    mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': IMAGES });
    render(<Reglages />);
    await userEvent.click(await screen.findByRole('button', { name: 'Créer mon overlay' }));
    const key = localStorage.getItem(KEY_STORAGE)!;
    expect(key).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(location.search).toBe('?k=' + key);
    expect(screen.getByRole('heading', { name: '1. Mes personnages' })).toBeInTheDocument();
  });

  it('affiche le motif d’une connexion ratée', async () => {
    at('/reglages?login=annule');
    mockApi({ 'GET /api/me': NO_ONE });
    render(<Reglages />);
    expect(await screen.findByText('Connexion annulée.')).toBeInTheDocument();
  });
});

describe('Mon overlay, avec une clé', () => {
  it("reprend la clé de l'adresse et charge images et pseudos", async () => {
    at('/reglages?k=' + KEY);
    const calls = mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': { back: 'https://blob/back.png', front: null, chars: ['Monperso'] } });
    render(<Reglages />);
    expect(await screen.findByDisplayValue('Monperso')).toBeInTheDocument();
    expect(calls.some((c) => c.url === '/api/images?k=' + KEY)).toBe(true);
    expect(localStorage.getItem(KEY_STORAGE)).toBe(KEY);
    expect(screen.getByTestId('slot-back').querySelector('.thumb')).toHaveClass('has');
    expect(screen.getByTestId('obs-url')).toHaveTextContent(location.origin + '/overlay?k=' + KEY);
  });

  it("reprend la clé gardée dans le navigateur", async () => {
    localStorage.setItem(KEY_STORAGE, KEY);
    mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': IMAGES });
    render(<Reglages />);
    await screen.findByRole('heading', { name: '1. Mes personnages' });
    expect(location.search).toBe('?k=' + KEY);
  });

  it("ne donne le lien OBS qu'une fois un personnage enregistré", async () => {
    at('/reglages?k=' + KEY);
    const calls = mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': IMAGES, 'POST /api/chars': { chars: ['Monperso'] } });
    render(<Reglages />);
    expect(await screen.findByText(/ton lien apparaît ici/)).toBeInTheDocument();
    expect(screen.queryByTestId('obs-url')).toBeNull();
    await userEvent.type(screen.getByLabelText('Pseudos'), ' Monperso , Mauvais pseudo! ');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/Enregistré, sauf les pseudos non reconnus/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ chars: ['Monperso', 'Mauvais pseudo!'] });
    expect(screen.getByLabelText('Pseudos')).toHaveValue('Monperso');
    expect(screen.getByTestId('obs-url')).toBeInTheDocument();
  });

  it('refuse une image de plus de 4 Mo sans l’envoyer', async () => {
    at('/reglages?k=' + KEY);
    const calls = mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': IMAGES });
    render(<Reglages />);
    const slot = await screen.findByTestId('slot-back');
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' });
    fireEvent.change(slot.querySelector('input[type=file]')!, { target: { files: [big] } });
    expect(await within(slot).findByText('Image trop lourde : 4 Mo maximum.')).toBeInTheDocument();
    expect(calls.some((c) => c.url.startsWith('/api/upload'))).toBe(false);
  });

  it('envoie puis retire une image', async () => {
    at('/reglages?k=' + KEY);
    const calls = mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': IMAGES, 'POST /api/upload': { url: 'https://blob/new.png' }, 'DELETE /api/upload': { ok: true } });
    render(<Reglages />);
    const slot = await screen.findByTestId('slot-front');
    const remove = within(slot).getByRole('button', { name: 'Retirer' });
    expect(remove).toBeDisabled();
    fireEvent.change(slot.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.png')] } });
    expect(await within(slot).findByText('Image enregistrée.')).toHaveClass('ok');
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: `/api/upload?k=${KEY}&slot=front` });
    expect(slot.querySelector('.thumb')).toHaveStyle({ backgroundImage: 'url("https://blob/new.png")' });
    await userEvent.click(remove);
    expect(await within(slot).findByText('Image retirée.')).toBeInTheDocument();
    expect(remove).toBeDisabled();
  });

  it("affiche l'erreur renvoyée par le serveur", async () => {
    at('/reglages?k=' + KEY);
    mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': IMAGES, 'POST /api/upload': { status: 415, body: { error: 'Format non accepté.' } } });
    render(<Reglages />);
    const slot = await screen.findByTestId('slot-back');
    fireEvent.change(slot.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.gif')] } });
    expect(await within(slot).findByText('Format non accepté.')).toHaveClass('err');
  });

  it('prévient quand le stockage ne répond pas', async () => {
    at('/reglages?k=' + KEY);
    mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': { status: 500 } });
    render(<Reglages />);
    expect(await screen.findAllByText('Stockage des images indisponible pour le moment.')).toHaveLength(2);
  });

  it('propose son design à la galerie', async () => {
    at('/reglages?k=' + KEY);
    const calls = mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': IMAGES, 'POST /api/publish': { ok: true } });
    render(<Reglages />);
    await userEvent.type(await screen.findByLabelText('Nom du design'), 'Mon dragon');
    await userEvent.type(screen.getByLabelText('Ton pseudo'), 'Moi');
    await userEvent.click(screen.getByRole('button', { name: 'Proposer' }));
    expect(await screen.findByText(/Design proposé/)).toBeInTheDocument();
    expect(calls.at(-1)).toMatchObject({ url: '/api/publish?k=' + KEY, body: { name: 'Mon dragon', author: 'Moi' } });
  });

  it('propose son design de forge à la galerie de la forge', async () => {
    at('/reglages?o=forge&k=' + KEY);
    const calls = mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': IMAGES, 'POST /api/publish': { ok: true }, 'POST /api/style': { ok: true } });
    render(<Reglages />);
    expect(await screen.findByRole('link', { name: 'Voir les designs de la communauté' })).toHaveAttribute('href', '/galerie?o=forge');
    await userEvent.type(screen.getByLabelText('Nom du design'), 'Mon enclume');
    await userEvent.click(screen.getByRole('button', { name: 'Proposer' }));
    expect(await screen.findByText(/Design proposé/)).toBeInTheDocument();
    expect(calls.find((c) => c.url.startsWith('/api/publish'))).toMatchObject({ url: '/api/publish?k=' + KEY + '&o=forge', body: { name: 'Mon enclume' } });
  });

  it('« Me déconnecter et oublier la clé » efface tout', async () => {
    at('/reglages?k=' + KEY);
    const calls = mockApi({ 'GET /api/me': { providers: {}, user: { uid: 'discord:1', name: 'Moi', provider: 'Discord', admin: false, key: KEY, linked: true } }, 'GET /api/images': IMAGES, 'POST /api/me': { ok: true } });
    render(<Reglages />);
    await userEvent.click(await screen.findByRole('button', { name: /Me déconnecter/ }));
    expect(calls.at(-1)).toMatchObject({ method: 'POST', body: { action: 'logout' } });
    expect(localStorage.getItem(KEY_STORAGE)).toBeNull();
    expect(location.search).toBe('');
    expect(await screen.findByRole('button', { name: 'Créer mon overlay' })).toBeInTheDocument();
  });
});

describe('Mon overlay, connecté', () => {
  const user = (over = {}) => ({ uid: 'discord:42', name: 'Moi', provider: 'Discord', admin: true, key: OTHER, linked: true, ...over });

  it('le compte décide de la clé', async () => {
    localStorage.setItem(KEY_STORAGE, KEY);
    mockApi({ 'GET /api/me': { providers: { discord: true }, user: user() }, 'GET /api/images': IMAGES });
    render(<Reglages />);
    expect(await screen.findByText(/Connecté avec Discord en tant que/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'modération de la galerie' })).toHaveAttribute('href', '/admin');
    expect(localStorage.getItem(KEY_STORAGE)).toBe(OTHER);
  });

  it("rattache au compte l'overlay déjà créé sur ce navigateur", async () => {
    localStorage.setItem(KEY_STORAGE, KEY);
    const calls = mockApi({ 'GET /api/me': { providers: {}, user: user({ linked: false }) }, 'POST /api/me': { key: KEY, linked: true }, 'GET /api/images': IMAGES });
    render(<Reglages />);
    await screen.findByText(/Connecté avec Discord/);
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ action: 'link', key: KEY });
    expect(localStorage.getItem(KEY_STORAGE)).toBe(KEY);
  });

  it('garde la clé du compte si le rattachement échoue', async () => {
    localStorage.setItem(KEY_STORAGE, KEY);
    mockApi({ 'GET /api/me': { providers: {}, user: user({ linked: false }) }, 'POST /api/me': { status: 500 }, 'GET /api/images': IMAGES });
    render(<Reglages />);
    await screen.findByText(/Connecté avec Discord/);
    expect(localStorage.getItem(KEY_STORAGE)).toBe(OTHER);
  });
});

describe('Mon overlay, onglet Forgemagie', () => {
  it('même clé, ses deux images et son lien OBS ; l’onglet est gardé dans l’adresse', async () => {
    at('/reglages?k=' + KEY);
    mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': { ...IMAGES, forgeBack: 'https://blob/forgeBack.png', forgeFront: null } });
    render(<Reglages />);
    await userEvent.click(await screen.findByRole('tab', { name: 'Forgemagie' }));
    expect(location.search).toBe('?k=' + KEY + '&o=forge');
    expect(screen.getByRole('heading', { name: 'Mon overlay Forgemagie' })).toBeInTheDocument();
    expect(screen.getByTestId('slot-forgeBack')).toBeInTheDocument();
    expect(screen.getByTestId('slot-forgeFront')).toBeInTheDocument();
    expect(screen.getByTestId('forge-obs-url')).toHaveTextContent(location.origin + '/forge?k=' + KEY);
    expect(screen.queryByRole('heading', { name: '1. Mes personnages' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Forgemagie' })).toHaveAttribute('aria-current', 'page');
    expect(document.documentElement).toHaveClass('theme-forge');
    expect(screen.getByText(location.origin + '/reglages?o=forge&k=' + KEY)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Songes Infinis' }));
    expect(document.documentElement).not.toHaveClass('theme-forge');
  });

  it("s'ouvre directement sur la forge avec ?o=forge", async () => {
    at('/reglages?o=forge&k=' + KEY);
    mockApi({ 'GET /api/me': NO_ONE, 'GET /api/images': IMAGES });
    render(<Reglages />);
    expect(await screen.findByRole('tab', { name: 'Forgemagie' })).toHaveAttribute('aria-selected', 'true');
  });
});
