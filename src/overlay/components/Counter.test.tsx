import { fireEvent, render, screen } from '@testing-library/react';
import { Counter, Track } from './Counter';
import { DEFAULTS, type OverlayState } from '../model';

const show = (over: Partial<OverlayState> = {}, runPulse = 0) =>
  <Counter state={{ ...DEFAULTS, ...over }} runPulse={runPulse} auto={false} />;

describe('Counter', () => {
  it('affiche salle, palier, difficulté et compteurs', () => {
    render(show({ room: 7, diff: 'Cauchemar', level: 2, runs: 4, leg: 3, legTotal: 10, last: 'Dragon', chests: 2, chestLabel: 'Malles' }));
    expect(screen.getByTestId('room')).toHaveTextContent('7');
    expect(screen.getByTestId('tier-n')).toHaveTextContent('Palier II');
    expect(screen.getByTestId('tier')).toHaveTextContent('Balades fantastiques');
    expect(screen.getByTestId('diff')).toHaveTextContent('Cauchemar II');
    expect(screen.getByTestId('runs')).toHaveTextContent('4');
    expect(screen.getByTestId('leg')).toHaveTextContent('3 / 10');
    expect(screen.getByTestId('last')).toHaveTextContent('Dragon');
    expect(screen.getByTestId('chests')).toHaveTextContent('2');
    expect(screen.getByText('Malles')).toBeInTheDocument();
  });

  it('masque le total des légendes à 0 et affiche un tiret sans dernier drop', () => {
    render(show({ leg: 3, legTotal: 0, last: '' }));
    expect(screen.getByTestId('leg')).toHaveTextContent(/^3$/);
    expect(screen.getByTestId('last')).toHaveTextContent('—');
  });

  it('salle 26 : fin du rêve', () => {
    render(show({ room: 26 }));
    expect(screen.getByTestId('tier-n')).toHaveTextContent('Fin du rêve');
  });

  it('masque les cases décochées', () => {
    render(show({ showLeg: false, showLast: false, showChests: false, fx: false }));
    expect(screen.getByTestId('panel')).toHaveClass('panel', 'hide-leg', 'hide-last', 'hide-chests', 'no-fx');
  });

  it("fait clignoter une case quand sa valeur monte, pas au chargement", () => {
    const { rerender } = render(show({ leg: 1, chests: 0 }));
    const cell = (id: string) => screen.getByTestId(id).closest('.cell')!;
    expect(cell('leg')).not.toHaveClass('flash');
    rerender(show({ leg: 2, chests: 0 }));
    expect(cell('leg')).toHaveClass('flash');
    expect(cell('chests')).not.toHaveClass('flash');
    rerender(show({ leg: 2, chests: 1, last: 'Ombre' }));
    expect(cell('chests')).toHaveClass('flash');
    expect(cell('last')).toHaveClass('flash');
  });

  it('ne clignote pas sans animations', () => {
    const { rerender } = render(show({ leg: 1, fx: false }));
    rerender(show({ leg: 2, fx: false }));
    expect(screen.getByTestId('leg').closest('.cell')).not.toHaveClass('flash');
  });

  it('fait clignoter « Runs » à chaque nouvelle run', () => {
    const { rerender } = render(show({}, 0));
    rerender(show({}, 1));
    expect(screen.getByTestId('runs').closest('.cell')).toHaveClass('flash');
  });

  it("montre l'icône de la légende une fois chargée", () => {
    render(show({ lastImg: 'leg.png' }));
    const img = screen.getByTestId('last').closest('.cell')!.querySelector('img')!;
    expect(img.closest('.icon')).not.toHaveClass('has');
    fireEvent.load(img);
    expect(img.closest('.icon')).toHaveClass('has');
    fireEvent.error(img);
    expect(img.closest('.icon')).not.toHaveClass('has');
  });

  it('ouvre les réglages au clic, sauf en démo', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Counter state={DEFAULTS} runPulse={0} auto={false} onClick={onClick} />);
    fireEvent.click(screen.getByTestId('panel'));
    expect(onClick).toHaveBeenCalled();
    expect(screen.getByTestId('panel')).toHaveAttribute('title', 'Clique pour ouvrir les réglages');
    rerender(show());
    expect(screen.getByTestId('panel')).not.toHaveAttribute('title');
  });
});

describe('Track', () => {
  it('26 salles : faites, en cours, fontaines et boss', () => {
    render(<Track room={5} />);
    const dot = (r: number) => screen.getByTestId('track').querySelector(`[data-room="${r}"]`)!;
    expect(screen.getByTestId('track').querySelectorAll('.dot')).toHaveLength(26);
    expect(screen.getByTestId('track').querySelectorAll('.gap')).toHaveLength(4);
    expect(dot(4)).toHaveClass('done', 'fountain');
    expect(dot(5)).toHaveClass('now');
    expect(dot(6)).not.toHaveClass('done');
    expect(dot(26)).toHaveClass('boss');
  });
});

describe('case Dernier drop', () => {
  it("n'affiche pas « Légende de », même pour un drop enregistré avant", () => {
    render(show({ last: 'Légende de Bworkette' }));
    expect(screen.getByTestId('last').textContent).toBe('Bworkette');
  });
  it('montre la run du drop en pastille, rien sans drop ou sans run connue', () => {
    const { rerender } = render(show({ last: 'Bworkette', lastRun: 12 }));
    expect(screen.getByTestId('last-run').textContent).toBe('Run 12');
    rerender(show({ last: 'Bworkette', lastRun: 0 }));
    expect(screen.queryByTestId('last-run')).toBeNull();
    rerender(show({ last: '', lastRun: 12 }));
    expect(screen.queryByTestId('last-run')).toBeNull();
  });
});
