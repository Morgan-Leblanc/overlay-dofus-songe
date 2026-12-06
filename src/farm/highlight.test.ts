import { act, renderHook } from '@testing-library/react';
import { HIGHLIGHT_MS, latestDrop, useHighlight, withHero } from './highlight';

const it_ = (id: number, lastGain: { n: number; at: number } | null = null) => ({ id, lastGain });

describe('latestDrop', () => {
  it('rien sans gain, ni pour un gain d’avant l’ouverture, ni une fois la durée passée', () => {
    expect(latestDrop([it_(1), it_(2)], 0, 10)).toBeNull();
    expect(latestDrop([it_(1, { n: 3, at: 50 })], 100, 120)).toBeNull();
    expect(latestDrop([it_(1, { n: 3, at: 150 })], 100, 150 + HIGHLIGHT_MS)).toBeNull();
    expect(latestDrop([it_(1, { n: 3, at: 150 })], 100, 150 + HIGHLIGHT_MS - 1)).toMatchObject({ ids: [1], hero: 1, until: 150 + HIGHLIGHT_MS });
  });

  it('le dernier gain l’emporte sur les précédents ; un retrait (−N) ne met rien en valeur', () => {
    const items = [it_(1, { n: 2, at: 200 }), it_(2, { n: 9, at: 300 }), it_(3, { n: -1, at: 400 })];
    expect(latestDrop(items, 0, 350)).toMatchObject({ ids: [2], hero: 2, at: 300 });
  });

  it('butin de fin de combat (même instant) : tous mis en valeur, la place centrale au plus gros, le premier à égalité', () => {
    const items = [it_(1, { n: 2, at: 500 }), it_(2, { n: 1, at: 100 }), it_(3, { n: 6, at: 500 }), it_(4, { n: 6, at: 500 })];
    expect(latestDrop(items, 0, 600)).toEqual({ ids: [1, 3, 4], hero: 3, at: 500, until: 500 + HIGHLIGHT_MS });
  });
});

describe('withHero', () => {
  const list = [1, 2, 3, 4].map((id) => ({ id }));
  it('échange seulement la vedette habituelle et l’item mis en valeur', () => {
    expect(withHero(list, 3).map((x) => x.id)).toEqual([3, 2, 1, 4]);
    expect(withHero(list, 1)).toBe(list);
    expect(withHero(list, null)).toBe(list);
    expect(withHero(list, 99)).toBe(list);
  });
});

describe('useHighlight', () => {
  it('dure quelques secondes puis s’éteint seul ; le drop suivant prend la place', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const since = 5_000;
    const { result, rerender } = renderHook(({ items, on }) => useHighlight(items, since, on), {
      initialProps: { items: [it_(1), it_(2)], on: true },
    });
    expect(result.current).toBeNull();
    rerender({ items: [it_(1), it_(2, { n: 4, at: Date.now() })], on: true });
    expect(result.current).toEqual({ ids: [2], hero: 2 });
    act(() => { vi.advanceTimersByTime(HIGHLIGHT_MS - 500); });
    expect(result.current).toEqual({ ids: [2], hero: 2 });
    // drop suivant avant la fin : il remplace le précédent, avec sa propre durée
    rerender({ items: [it_(1, { n: 1, at: Date.now() }), it_(2, { n: 4, at: 10_000 })], on: true });
    expect(result.current).toEqual({ ids: [1], hero: 1 });
    act(() => { vi.advanceTimersByTime(HIGHLIGHT_MS - 100); });
    expect(result.current).toEqual({ ids: [1], hero: 1 });
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current).toBeNull();
  });

  it('option décochée : jamais de mise en valeur', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const { result } = renderHook(() => useHighlight([it_(1, { n: 4, at: 9_000 })], 0, false));
    expect(result.current).toBeNull();
  });

  it('« réduire les animations » : les lignes s’éclairent, mais rien ne change de place dans la vitrine', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    const { result } = renderHook(() => useHighlight([it_(1), it_(2, { n: 4, at: 9_500 }), it_(3, { n: 9, at: 9_500 })], 0, true));
    expect(result.current).toEqual({ ids: [2, 3], hero: null });
  });
});
