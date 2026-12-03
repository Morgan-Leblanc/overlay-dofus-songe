import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Forge } from './Forge';
import { Calibrate } from './components/Calibrate';
import { STORAGE_KEY } from './model';

const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
const open = () => { fireEvent.click(screen.getByTestId('forge-card')); return screen.getByRole('form', { name: 'Réglages' }); };

describe('Forge', () => {
  it('démo : un objet, son jet, ses lignes, le dernier exo ; pas de réglages', () => {
    render(<Forge demo />);
    expect(screen.getByTestId('item')).toHaveTextContent('Amulette du Cycloïde');
    expect(screen.getByTestId('jet')).toHaveTextContent('%');
    expect(screen.getAllByTestId('forge-line').length).toBeGreaterThan(3);
    expect(screen.getByTestId('last-exo')).toHaveTextContent('1 PM');
    fireEvent.click(screen.getByTestId('forge-card'));
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('vierge : en attente de la forge, réglages qui demandent un cadrage', () => {
    render(<Forge demo={false} />);
    expect(screen.getByTestId('item')).toHaveTextContent('En attente de la forge');
    const form = open();
    expect(within(form).getByRole('button', { name: 'Cadrer la fenêtre de forgemagie' })).toBeInTheDocument();
  });

  it("l'annonce d'exo s'affiche puis s'efface", () => {
    vi.useFakeTimers();
    render(<Forge demo={false} />);
    fireEvent.click(within(open()).getByRole('button', { name: "Tester l'annonce d'exo" }));
    expect(screen.getByTestId('exo-burst')).toHaveTextContent('1 PA');
    act(() => { vi.advanceTimersByTime(6010); });
    expect(screen.queryByTestId('exo-burst')).toBeNull();
    vi.useRealTimers();
  });

  it('sans animations, pas d’annonce', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ fx: false }));
    render(<Forge demo={false} />);
    fireEvent.click(within(open()).getByRole('button', { name: "Tester l'annonce d'exo" }));
    expect(screen.queryByTestId('exo-burst')).toBeNull();
  });

  it('les compteurs et réglages sont gardés dans le navigateur', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ runes: 9, exoCount: 2, lastExo: { item: 'Cape', label: '1 PO', at: Date.now() } }));
    render(<Forge demo={false} />);
    expect(screen.getByTestId('runes')).toHaveTextContent('9');
    expect(screen.getByTestId('last-exo')).toHaveTextContent('1 PO');
    expect(screen.getByTestId('last-exo-item')).toHaveTextContent('sur Cape');
    const form = open();
    fireEvent.click(within(form).getByRole('button', { name: '+1 rune' }));
    expect(saved().runes).toBe(10);
    fireEvent.click(within(form).getByRole('button', { name: 'Remettre les compteurs à zéro' }));
    expect(saved()).toMatchObject({ runes: 0, exoCount: 0 });
    fireEvent.click(within(form).getByRole('button', { name: 'Oublier le dernier exo' }));
    expect(screen.getByTestId('last-exo')).toHaveTextContent('—');
    expect(saved().lastExo).toBeNull();
  });
});

describe('Calibrate', () => {
  /** La capture affichée occupe 500 × 250 px à l'écran. */
  function drawn(onSave = vi.fn()) {
    render(<Calibrate capture={async () => 'data:image/png;base64,xx'} region={null} onSave={onSave} onCancel={() => {}} />);
    return onSave;
  }
  const rect = { left: 0, top: 0, width: 500, height: 250, right: 500, bottom: 250, x: 0, y: 0, toJSON: () => ({}) };

  it('trace un rectangle et le garde en fractions de la capture', async () => {
    const onSave = drawn();
    const shot = await screen.findByTestId('shot');
    shot.getBoundingClientRect = () => rect as DOMRect;
    const save = screen.getByRole('button', { name: 'Enregistrer le cadre' });
    expect(save).toBeDisabled();
    fireEvent.pointerDown(shot, { clientX: 300, clientY: 200 });
    fireEvent.pointerMove(shot, { clientX: 100, clientY: 50 });
    fireEvent.pointerUp(shot);
    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledWith({ x: 0.2, y: 0.2, w: 0.4, h: 0.6 });
  });

  it('sans OBS : pas de capture, consigne affichée', async () => {
    render(<Calibrate capture={async () => null} region={null} onSave={() => {}} onCancel={() => {}} />);
    expect(await screen.findByText(/le suivi auto doit être connecté à OBS/)).toBeInTheDocument();
  });
});

describe('réglages depuis OBS (Interagir)', () => {
  it("l'apparence n'est plus dans Interagir ; les anciens réglages gardés dans OBS s'appliquent encore", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      title: 'Forge du soir', theme: 'nuit', maxLines: 3, showRunes: false,
      lines: Array.from({ length: 10 }, (_, i) => ({ stat: 'Stat ' + i, value: i, pct: false, min: 0, max: 10, exo: false })),
    }));
    render(<Forge demo={false} />);
    expect(screen.getByTestId('title')).toHaveTextContent('Forge du soir');
    expect(screen.getByTestId('forge-card')).toHaveClass('nuit');
    expect(screen.getAllByTestId('forge-line')).toHaveLength(3);
    expect(screen.queryByTestId('runes')).toBeNull();
    const form = open();
    expect(within(form).queryByLabelText('Titre')).toBeNull();
    expect(within(form).queryByLabelText('Image derrière')).toBeNull();
    expect(within(form).getByText(/dans l'atelier du site/)).toBeInTheDocument();
  });

  it('exos annoncés : décocher PA, monter le seuil des dommages distance', () => {
    render(<Forge demo={false} />);
    const form = open();
    fireEvent.click(within(form).getByLabelText('PA'));
    fireEvent.change(within(form).getByLabelText('Seuil % Dommages distance'), { target: { value: '4' } });
    expect(saved().exoRules).toMatchObject({ PA: 0, PM: 1, 'Dommages distance': 4, 'Dommages aux sorts': 2 });
  });

  it('anciennes images du panneau : derrière et devant la carte, en haut, comme le dragon des Songes', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ decorImg: 'https://img.test/persos.png', decorFrontImg: 'https://img.test/marteau.png', decorSize: 50 }));
    render(<Forge demo={false} />);
    const back = screen.getByTestId('decor');
    expect(back).toHaveAttribute('src', 'https://img.test/persos.png');
    expect(back).toHaveClass('drac');
    expect(screen.getByTestId('forge-wrap')).toHaveClass('has-drac');
    expect(screen.getByTestId('forge-wrap')).toHaveStyle({ paddingTop: '190px' });
    expect(back).toHaveStyle({ width: '260px', left: '150px' });
    expect(screen.getByTestId('decor-front')).toHaveClass('drac', 'front');
  });

  it('images chargées : elles se posent sur la carte, seul le socle mord sur le cadre', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ decorImg: 'https://img.test/scene.png' }));
    render(<Forge demo={false} />);
    const back = screen.getByTestId('decor');
    Object.defineProperty(back, 'naturalWidth', { value: 1000 });
    Object.defineProperty(back, 'naturalHeight', { value: 1000 });
    fireEvent.load(back);
    // 520 px de large, donc 520 px de haut : 506 px au-dessus de la carte, 14 px sur le cadre
    expect(screen.getByTestId('forge-wrap')).toHaveStyle({ paddingTop: '506px' });
    expect(back).toHaveStyle({ top: '0px', width: '520px' });
  });

  it('reprend l’ancienne option « image devant la carte »', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ decorImg: 'https://img.test/a.png', decorFront: true }));
    render(<Forge demo={false} />);
    expect(screen.getByTestId('decor-front')).toHaveAttribute('src', 'https://img.test/a.png');
    expect(screen.queryByTestId('decor')).toBeNull();
  });

  it("refuse une adresse d'image douteuse", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ decorImg: 'javascript:alert(1)' }));
    render(<Forge demo={false} />);
    expect(screen.queryByTestId('decor')).toBeNull();
  });
});

describe('images de la page Mon overlay (?k=)', () => {
  it('image derrière et image devant la carte, comme pour le dragon', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      back: null, front: null, forgeBack: 'https://blob.test/u/x/forgeBack.png?v=1', forgeFront: 'https://blob.test/u/x/forgeFront.png?v=1', chars: [],
    })));
    render(<Forge demo={false} myKey="abcdefghijklmnopqrstuvwxyz012345" />);
    expect(await screen.findByTestId('decor')).toHaveAttribute('src', 'https://blob.test/u/x/forgeBack.png?v=1');
    expect(screen.getByTestId('decor-front')).toHaveAttribute('src', 'https://blob.test/u/x/forgeFront.png?v=1');
    expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringContaining('/api/images?k=abcdefghijklmnopqrstuvwxyz012345'), expect.anything());
  });
});

describe("apparence réglée dans l'atelier", () => {
  it('celle enregistrée sur la clé passe avant les anciens réglages gardés dans OBS', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ title: 'Ancien titre' }));
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => new Response(JSON.stringify(String(input).includes('/api/images')
      ? { back: null, front: null, forgeBack: null, forgeFront: null, chars: [], styles: { songes: null, forge: 'https://blob.test/style-forge.json?v=2' } }
      : { title: 'Ma forge', theme: 'nuit', exoColor: '#ff00aa', scale: 80 })));
    render(<Forge demo={false} myKey="abcdefghijklmnopqrstuvwxyz012345" />);
    await vi.waitFor(() => expect(screen.getByTestId('title')).toHaveTextContent('Ma forge'));
    expect(screen.getByTestId('forge-card')).toHaveClass('nuit');
    const wrap = screen.getByTestId('forge-wrap');
    expect(wrap.style.getPropertyValue('--u-exo')).toBe('#ff00aa');
    expect(wrap.style.zoom).toBe('0.8');
  });

  it("dans l'aperçu (?atelier=1), l'apparence et les images arrivent en direct de la page", () => {
    history.replaceState(null, '', '/forge?demo=1&atelier=1');
    try {
      render(<Forge demo />);
      act(() => {
        dispatchEvent(new MessageEvent('message', { origin: location.origin, data: { type: 'atelier', style: { title: 'Aperçu', font: 'grenze' }, back: 'https://img.test/b.png', front: null } }));
      });
      expect(screen.getByTestId('title')).toHaveTextContent('Aperçu');
      expect(screen.getByTestId('decor')).toHaveAttribute('src', 'https://img.test/b.png');
      expect(screen.getByTestId('forge-wrap').style.fontFamily).toContain('Grenze');
      // un message d'une autre origine est ignoré
      act(() => {
        dispatchEvent(new MessageEvent('message', { origin: 'https://autre.site', data: { type: 'atelier', style: { title: 'Pirate' }, back: null, front: null } }));
      });
      expect(screen.getByTestId('title')).toHaveTextContent('Aperçu');
    } finally {
      history.replaceState(null, '', '/');
    }
  });
});
