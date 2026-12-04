import { onImages } from './api';

const IMAGES = { back: 'b', front: null, chars: [], styles: {} };

describe('lecture des images par les overlays', () => {
  it('une seule lecture pour toute la page, même à plusieurs, et plus rien ensuite', async () => {
    vi.useFakeTimers();
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(IMAGES)));
    const got: unknown[] = [];
    onImages('cle', (d) => got.push(d));   // Songes
    onImages('cle', (d) => got.push(d));   // Forge
    onImages('cle', (d) => got.push(d));   // Multi
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(got).toHaveLength(3);
  });

  it("réessaie toutes les 30 s seulement si la lecture a échoué", async () => {
    vi.useFakeTimers();
    let n = 0;
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => (++n < 3 ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(IMAGES))));
    const use = vi.fn();
    onImages('cle', use);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(use).toHaveBeenCalledTimes(1);
  });
});
