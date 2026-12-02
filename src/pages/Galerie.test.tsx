import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Galerie } from './Galerie';
import { DESIGNS, mockApi } from '../test/http';
import { KEY_STORAGE } from '../lib/overlayKey';

const KEY = 'abcdefghijklmnopqrstuvwxyz012345';

describe('Galerie', () => {
  it('liste les designs publiés', async () => {
    mockApi({ 'GET /api/gallery': { designs: DESIGNS } });
    render(<Galerie />);
    expect(await screen.findByText('Œuf rouge')).toBeInTheDocument();
    expect(screen.getByText('par Bob')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Utiliser ce design' })).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'Galerie' })).toHaveAttribute('aria-current', 'page');
  });

  it('invite à proposer le premier design quand la galerie est vide', async () => {
    mockApi({ 'GET /api/gallery': { designs: [] } });
    render(<Galerie />);
    expect(await screen.findByText(/Aucun design publié/)).toBeInTheDocument();
  });

  it('prévient quand la galerie ne répond pas', async () => {
    mockApi({ 'GET /api/gallery': { status: 500 } });
    render(<Galerie />);
    expect(await screen.findByText('La galerie est indisponible pour le moment.')).toBeInTheDocument();
  });

  it('applique un design après confirmation', async () => {
    localStorage.setItem(KEY_STORAGE, KEY);
    const calls = mockApi({ 'GET /api/gallery': { designs: DESIGNS }, 'POST /api/use': { ok: true } });
    render(<Galerie />);
    const btn = (await screen.findAllByRole('button', { name: 'Utiliser ce design' }))[1];
    await userEvent.click(btn);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Appliquer « Œuf vert » à ton overlay ?');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remplacer mes images' }));
    expect(await screen.findByRole('button', { name: 'Appliqué à ton overlay' })).toBeDisabled();
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: `/api/use?k=${KEY}&id=b` });
  });

  it("n'applique rien si on annule", async () => {
    localStorage.setItem(KEY_STORAGE, KEY);
    const calls = mockApi({ 'GET /api/gallery': { designs: DESIGNS } });
    render(<Galerie />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Utiliser ce design' }))[0]);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' }));
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
    expect(screen.getAllByRole('button', { name: 'Utiliser ce design' })[0]).toBeEnabled();
  });

  it("signale l'échec de l'application", async () => {
    localStorage.setItem(KEY_STORAGE, KEY);
    mockApi({ 'GET /api/gallery': { designs: DESIGNS }, 'POST /api/use': { status: 404 } });
    render(<Galerie />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Utiliser ce design' }))[0]);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remplacer mes images' }));
    expect(await screen.findByRole('button', { name: 'Échec, réessaie' })).toBeInTheDocument();
  });
});
