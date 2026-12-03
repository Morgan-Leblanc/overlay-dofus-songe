import { cleanImage, fitSize } from './image';

describe('image de décor', () => {
  it('accepte http(s), un chemin du site, une image gardée ; refuse le reste', () => {
    expect(cleanImage(' https://img.test/a.png ')).toBe('https://img.test/a.png');
    expect(cleanImage('/forge/decor.png')).toBe('/forge/decor.png');
    expect(cleanImage('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    for (const bad of ['javascript:alert(1)', 'data:text/html;base64,AAAA', 'https://a.test/x" onerror="x', 'decor.png', ''])
      expect(cleanImage(bad)).toBe('');
  });
  it('réduit une grande image sans la déformer, laisse une petite telle quelle', () => {
    expect(fitSize(2800, 1400)).toEqual({ w: 1400, h: 700 });
    expect(fitSize(600, 400)).toEqual({ w: 600, h: 400 });
  });
});
