import { colorDistance, hexToRgb, isHex, luma, matchesAny, rgbToHex } from './color';

describe('couleurs', () => {
  it('lit et réécrit les codes hexadécimaux', () => {
    expect(hexToRgb('#ff8000')).toEqual({ r: 1, g: 128 / 255, b: 0 });
    expect(hexToRgb('f0f')).toEqual({ r: 1, g: 0, b: 1 });
    expect(rgbToHex(hexToRgb('#A57BFF'))).toBe('#a57bff');
    expect(rgbToHex({ r: 2, g: -1, b: 0.5 })).toBe('#ff0080');
    expect(() => hexToRgb('#12345')).toThrow();
    expect(isHex('#abc')).toBe(true);
    expect(isHex('zzz')).toBe(false);
  });

  it('distance : 0 pour la même couleur, faible entre noir et blanc (luminosité peu pesée), symétrique', () => {
    const pink = hexToRgb('#f07df0'), white = hexToRgb('#ffffff'), black = hexToRgb('#000000');
    expect(colorDistance(pink, pink)).toBe(0);
    expect(colorDistance(black, white)).toBeCloseTo(Math.sqrt(0.05), 10);
    expect(colorDistance(hexToRgb('#ff00ff'), hexToRgb('#00ff00'))).toBeGreaterThan(0.6);
    expect(colorDistance(pink, white)).toBeCloseTo(colorDistance(white, pink), 12);
  });

  it('la teinte compte plus que la luminosité : or pâle de l’alliance contre jaune pâle des infos', () => {
    const gold = hexToRgb('#e4d9a2');
    expect(colorDistance(gold, hexToRgb('#c8bf8e'))).toBeLessThan(0.03);    // même or, plus sombre (bord de lettre)
    expect(colorDistance(gold, hexToRgb('#e9ebb6'))).toBeGreaterThan(0.03); // pseudo jaune pâle, même luminosité
  });

  it('une teinte proche passe la tolérance, le texte blanc et un bord anti-aliasé non', () => {
    const pink = hexToRgb('#f07df0');
    const bg = hexToRgb('#16181f');
    const near = hexToRgb('#ea80ee');
    const edge = { r: (pink.r + bg.r) / 2, g: (pink.g + bg.g) / 2, b: (pink.b + bg.b) / 2 };
    expect(matchesAny(near, [pink], 0.12)).toBe(true);
    expect(matchesAny(hexToRgb('#ffffff'), [pink], 0.12)).toBe(false);
    expect(matchesAny(edge, [pink], 0.12)).toBe(false);
    expect(matchesAny(near, [], 1)).toBe(false);
  });

  it('luminosité perçue', () => {
    expect(luma(hexToRgb('#ffffff'))).toBeCloseTo(1, 6);
    expect(luma(hexToRgb('#00ff00'))).toBeGreaterThan(luma(hexToRgb('#ff0000')));
  });
});
