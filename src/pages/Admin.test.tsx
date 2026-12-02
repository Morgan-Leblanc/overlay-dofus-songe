import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Admin } from './Admin';
import { DESIGNS, mockApi } from '../test/http';

describe('Admin', () => {
  it('charge la modération avec la session du compte', async () => {
    const calls = mockApi({ 'GET /api/moderate': { pending: [DESIGNS[0]], published: [DESIGNS[1], DESIGNS[2]] } });
    render(<Admin />);
    expect(await screen.findByText(/1 en attente, 2 publié\(s\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publier' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retirer de la galerie' })).toHaveLength(2);
    expect(calls[0].url).toBe('/api/moderate?admin=');
  });

  it("affiche le refus du serveur", async () => {
    mockApi({ 'GET /api/moderate': { status: 403, body: { error: 'clé refusée' } } });
    render(<Admin />);
    expect(await screen.findByText('clé refusée')).toBeInTheDocument();
  });

  it("ouvre avec la clé de secours et la garde pour l'onglet", async () => {
    let ok = false;
    const calls = mockApi({ 'GET /api/moderate': () => (ok ? { pending: [], published: [] } : { status: 403, body: { error: 'non' } }) });
    render(<Admin />);
    await screen.findByText('non');
    ok = true;
    await userEvent.type(screen.getByLabelText("Clé d'administration"), 'secours{Enter}');
    expect(await screen.findByText(/0 en attente/)).toBeInTheDocument();
    expect(calls.at(-1)!.url).toBe('/api/moderate?admin=secours');
    expect(sessionStorage.getItem('songes-admin')).toBe('secours');
  });

  it('publie un design puis recharge la liste', async () => {
    let published = false;
    const calls = mockApi({
      'GET /api/moderate': () => (published ? { pending: [], published: [DESIGNS[0]] } : { pending: [DESIGNS[0]], published: [] }),
      'POST /api/moderate': () => { published = true; return { ok: true }; },
    });
    render(<Admin />);
    await userEvent.click(await screen.findByRole('button', { name: 'Publier' }));
    expect(await screen.findByText(/0 en attente, 1 publié/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')!.url).toBe('/api/moderate?admin=&id=a&action=approve');
  });
});
