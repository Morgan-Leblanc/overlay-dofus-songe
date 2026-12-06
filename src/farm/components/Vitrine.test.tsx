import { act, fireEvent, render, screen } from '@testing-library/react';
import { Vitrine } from './Vitrine';
import { Farm } from '../Farm';
import { STORAGE_KEY, type FarmItem } from '../model';
import { farmStyle } from '../../lib/style';

const item = (id: number, img: string, lastGain: FarmItem['lastGain'] = null): FarmItem =>
  ({ id, name: 'Item ' + id, level: 1, img, cat: 'res', count: 3, goal: 0, lastGain });

describe('Vitrine', () => {
  it('éteinte par défaut dans l’atelier', () => {
    expect(farmStyle(null).vitrine).toBe(false);
    expect(farmStyle({ vitrine: true }).vitrine).toBe(true);
  });

  it('une image cassée est retirée et l’éventail se recompose ; plus rien si aucune ne charge', () => {
    render(<Vitrine items={[item(1, '/a.png'), item(2, '/b.png')]} theme="nuit" fx since={0} />);
    const imgs = () => screen.getAllByTestId('vitrine-slot').map((s) => s.querySelector('img')!.getAttribute('src'));
    expect(imgs()).toContain('/b.png');
    fireEvent.error(screen.getAllByTestId('vitrine-slot').find((s) => s.querySelector('img')!.getAttribute('src') === '/b.png')!.querySelector('img')!);
    expect(imgs().every((s) => s === '/a.png')).toBe(true);
    fireEvent.error(screen.getAllByTestId('vitrine-slot')[0].querySelector('img')!);
    expect(screen.queryByTestId('vitrine')).toBeNull();
  });

  it('les images s’affichent une fois chargées ; images paresseuses', () => {
    render(<Vitrine items={[item(1, '/a.png')]} theme="nuit" fx since={0} />);
    const slot = screen.getAllByTestId('vitrine-slot')[0];
    expect(slot.querySelector('img')).toHaveAttribute('loading', 'lazy');
    expect(slot).not.toHaveClass('ok');
    fireEvent.load(slot.querySelector('img')!);
    expect(slot).toHaveClass('ok');
  });

  it('un gain récent fait sauter les images de l’item, pas un gain d’avant l’ouverture ni sans animations', () => {
    const { rerender, container } = render(<Vitrine items={[item(1, '/a.png', { n: 2, at: 50 }), item(2, '/b.png')]} theme="nuit" fx since={100} />);
    expect(container.querySelectorAll('.v-pop.on')).toHaveLength(0);
    rerender(<Vitrine items={[item(1, '/a.png', { n: 2, at: 150 }), item(2, '/b.png')]} theme="nuit" fx since={100} />);
    const popped = [...container.querySelectorAll('.v-pop.on img')].map((i) => i.getAttribute('src'));
    expect(popped.length).toBeGreaterThan(0);
    expect(popped.every((s) => s === '/a.png')).toBe(true);
    rerender(<Vitrine items={[item(1, '/a.png', { n: 2, at: 150 })]} theme="nuit" fx={false} since={100} />);
    expect(container.querySelectorAll('.v-pop.on')).toHaveLength(0);
    expect(screen.getByTestId('vitrine')).toHaveClass('still');
  });

  it('Farm : absente par défaut, affichée par l’atelier, jamais dans le dock', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: [item(1, '/a.png')] }));
    history.replaceState(null, '', '/farm?atelier=1');
    try {
      const { unmount } = render(<Farm demo={false} />);
      expect(screen.queryByTestId('vitrine')).toBeNull();
      await act(async () => {
        dispatchEvent(new MessageEvent('message', { origin: location.origin, data: { type: 'atelier', kind: 'farm', style: { vitrine: true } } }));
      });
      expect(screen.getByTestId('vitrine')).toBeInTheDocument();
      expect(screen.getByTestId('farm-wrap').style.paddingTop).toBe('146px');
      unmount();
      render(<Farm demo={false} dock />);
      expect(screen.queryByTestId('vitrine')).toBeNull();
    } finally { history.replaceState(null, '', '/'); }
  });
});
