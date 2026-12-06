import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Farm } from './Farm';
import { STORAGE_KEY } from './model';
import { forgetSearches } from './dofusdb';

const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
const open = () => { fireEvent.click(screen.getByTestId('farm-card')); return screen.getByRole('form', { name: 'Réglages' }); };
const BLE = { id: 289, name: { fr: 'Blé' }, level: 1, iconId: 34009, typeId: 34, img: 'https://api.dofusdb.fr/img/items/34009.png' };

afterEach(() => forgetSearches());

describe('Farm', () => {
  it('démo : des items, leur compteur et leur objectif ; pas de réglages', () => {
    render(<Farm demo />);
    expect(screen.getAllByTestId('farm-item')).toHaveLength(4);
    expect(screen.getAllByTestId('farm-count')[0]).toHaveTextContent(/124\s*\/\s*500/);
    expect(screen.getAllByTestId('farm-count')[2]).toHaveTextContent(/^41$/);   // sans objectif : juste le compteur
    fireEvent.click(screen.getByTestId('farm-card'));
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('vierge : invite à ajouter un item, puis recherche DofusDB → sélection → objectif → +/−', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: [BLE] }) } as Response);
    render(<Farm demo={false} />);
    expect(screen.getByTestId('farm-empty')).toHaveTextContent('Aucun item suivi');
    const form = open();
    fireEvent.change(within(form).getByRole('searchbox', { name: 'Chercher un item' }), { target: { value: 'Blé' } });
    const option = await within(form).findByRole('option', { name: /Blé/ }, { timeout: 2000 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0][0])).toContain('slug.fr%5B%24search%5D=ble');
    fireEvent.click(option);
    expect(screen.getAllByTestId('farm-item')).toHaveLength(1);
    expect(saved().items[0]).toMatchObject({ id: 289, name: 'Blé', count: 0 });

    fireEvent.change(within(form).getByLabelText('Objectif Blé'), { target: { value: '10' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Ajouter 1 Blé' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Ajouter 1 Blé' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Retirer 1 Blé' }));
    expect(screen.getByTestId('farm-count')).toHaveTextContent(/1\s*\/\s*10/);
    expect(screen.getByTestId('farm-pop')).toHaveTextContent('+1');
    fireEvent.change(within(form).getByLabelText('Compteur Blé'), { target: { value: '7' } });
    expect(saved().items[0]).toMatchObject({ count: 7, goal: 10 });
    fireEvent.click(within(form).getByRole('button', { name: 'Remettre Blé à zéro' }));
    expect(saved().items[0].count).toBe(0);
    fireEvent.click(within(form).getByRole('button', { name: 'Ne plus suivre Blé' }));
    expect(screen.getByTestId('farm-empty')).toBeInTheDocument();
  });

  it('la source suit les changements faits dans le dock (même stockage)', () => {
    render(<Farm demo={false} />);
    const next = { items: [{ id: 289, name: 'Blé', level: 1, img: '', cat: 'res', count: 42, goal: 0, lastGain: null }] };
    act(() => { dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: JSON.stringify(next) })); });
    expect(screen.getByTestId('farm-count')).toHaveTextContent('42');
  });

  it('dock : le panneau seul, sans cadrage (fait depuis la source)', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: [{ id: 289, name: 'Blé', count: 3 }] }));
    render(<Farm demo={false} dock />);
    expect(screen.queryByTestId('farm-card')).toBeNull();
    const form = screen.getByRole('form', { name: 'Réglages' });
    expect(within(form).getByLabelText('Compteur Blé')).toHaveValue(3);
    expect(within(form).queryByRole('button', { name: /Cadrer/ })).toBeNull();
  });
});
