import { fireEvent, render, screen, within } from '@testing-library/react';
import { MasqueChat } from './MasqueChat';
import { loadSettings, sanitize } from './storage';
import { DEFAULT_SETTINGS } from './algorithm';

describe('page Masque du chat', () => {
  it('liste les couleurs de départ, avec un code hexa éditable et validé', () => {
    render(<MasqueChat />);
    const hex = screen.getByLabelText('Code de la couleur 1') as HTMLInputElement;
    expect(hex.value).toBe('#f07df0');
    fireEvent.change(hex, { target: { value: '#00E5FF' } });
    expect(loadSettings().colors[0].hex).toBe('#00e5ff');
    fireEvent.change(hex, { target: { value: '#zz' } });
    expect(hex).toHaveAttribute('aria-invalid', 'true');
    expect(loadSettings().colors[0].hex).toBe('#00e5ff');   // valeur invalide : rien n'est enregistré
  });

  it('ajoute et retire des couleurs, 6 au maximum', () => {
    render(<MasqueChat />);
    expect(screen.getAllByLabelText(/^Code de la couleur/)).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Groupe' }));
    fireEvent.click(screen.getByRole('button', { name: 'Commerce' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une couleur' }));
    expect(screen.getAllByLabelText(/^Code de la couleur/)).toHaveLength(6);
    expect(screen.getByRole('button', { name: 'Recrutement' })).toBeDisabled();
    expect(screen.getByText(/6 couleurs au maximum/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Retirer la couleur 1'));
    expect(screen.getAllByLabelText(/^Code de la couleur/)).toHaveLength(5);
    expect(loadSettings().colors.map((c) => c.label)).toEqual(['Guilde', 'Alliance', 'Groupe', 'Commerce', '']);
  });

  it('mode « couche par-dessus, fond auto » par défaut, et le filtre reprend les réglages', () => {
    render(<MasqueChat />);
    const modes = screen.getByRole('radiogroup', { name: 'Mode' });
    expect(within(modes).getByRole('radio', { name: /Couche par-dessus, fond auto/ })).toBeChecked();
    fireEvent.click(within(modes).getByRole('radio', { name: /couleur fixe/ }));
    expect(screen.getByText(/uniform int Mode</).textContent).toMatch(/> = 1;/);
    expect(screen.getByRole('button', { name: /Télécharger masque-chat-dofus\.shader/ })).toBeInTheDocument();
  });

  it('donne le pas-à-pas Dofus puis OBS', () => {
    render(<MasqueChat />);
    expect(screen.getByText(/donne une couleur bien à part à chaque canal/)).toBeInTheDocument();
    expect(screen.getByText('#ff00ff')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Installer le filtre dans OBS' })).toBeInTheDocument();
    expect(screen.getAllByText(/pile sur le chat d'origine/).length).toBeGreaterThan(0);
  });
});

describe('réglages enregistrés', () => {
  it('relit et revalide ce qui est stocké', () => {
    expect(sanitize(null)).toBe(DEFAULT_SETTINGS);
    const s = sanitize({ colors: [{ hex: 'F0F', label: 'x' }, { hex: 'nope' }], tolerance: 9, lineHeight: 2, minHits: 'a', mode: 7, fill: '#123', bgMaxLuma: 0.5 });
    expect(s.colors).toEqual([{ hex: '#ff00ff', on: true, label: 'x' }]);
    expect(s.tolerance).toBe(0.25);
    expect(s.lineHeight).toBe(4);
    expect(s.minHits).toBe(DEFAULT_SETTINGS.minHits);
    expect(s.mode).toBe(0);
    expect(s.fill).toBe('#112233');
  });

  it('stockage illisible : réglages par défaut', () => {
    localStorage.setItem('masque-chat:v1', '{pas du json');
    expect(loadSettings()).toBe(DEFAULT_SETTINGS);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqué'); });
    expect(loadSettings()).toBe(DEFAULT_SETTINGS);
  });
});
