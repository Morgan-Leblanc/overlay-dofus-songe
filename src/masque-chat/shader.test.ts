import { DEFAULT_SETTINGS, MODES, SAMPLES } from './algorithm';
import { generateShader, SHADER_FILENAME } from './shader';

const uniformDefault = (src: string, name: string) => {
  const m = src.match(new RegExp(`uniform \\w+ ${name}(?:<[\\s\\S]*?>)?\\s*=\\s*([^;]+);`));
  return m?.[1].trim();
};

describe('génération du shader', () => {
  const src = generateShader(DEFAULT_SETTINGS);

  it('reprend les réglages comme valeurs par défaut', () => {
    const s = generateShader({
      ...DEFAULT_SETTINGS, tolerance: 0.2, lineHeight: 22, minHits: 9, mode: 2, fill: '#336699', bgMaxLuma: 0.3,
      colors: [{ hex: '#ff0000', on: true, label: 'Rouge "vif"' }, { hex: '#00ff00', on: false, label: 'Vert' }],
    });
    expect(uniformDefault(s, 'Tolerance')).toBe('0.2');
    expect(uniformDefault(s, 'Line_Height')).toBe('22');
    expect(uniformDefault(s, 'Min_Hits')).toBe('9');
    expect(uniformDefault(s, 'Mode')).toBe('2');
    expect(uniformDefault(s, 'Bg_Max_Luma')).toBe('0.3');
    expect(uniformDefault(s, 'Fill_Color')).toBe('{0.2, 0.4, 0.6, 1.0}');
    expect(uniformDefault(s, 'Color_1')).toBe('{1.0, 0.0, 0.0, 1.0}');
    expect(uniformDefault(s, 'Enable_1')).toBe('true');
    expect(uniformDefault(s, 'Enable_2')).toBe('false');
    expect(uniformDefault(s, 'Enable_6')).toBe('false');   // emplacements libres : désactivés
    expect(s).toContain('Rouge  vif ');                     // pas de guillemet qui casserait l'annotation
    expect(s).not.toContain('"vif"');
  });

  it('borne les entiers aux limites des curseurs OBS', () => {
    const s = generateShader({ ...DEFAULT_SETTINGS, lineHeight: 500, minHits: 0, mode: 9 as never });
    expect(uniformDefault(s, 'Line_Height')).toBe('80');
    expect(uniformDefault(s, 'Min_Hits')).toBe('1');
    expect(uniformDefault(s, 'Mode')).toBe(String(MODES.length - 1));
  });

  it('mode par défaut : couche par-dessus, fond auto', () => {
    expect(uniformDefault(src, 'Mode')).toBe('0');
    expect(src).toContain('string option_0_label = "Couche par-dessus, fond auto";');
    for (const m of MODES) expect(src).toContain(`int option_${m.value}_value = ${m.value};`);
  });

  it('structure attendue par obs-shaderfilter (format .shader)', () => {
    expect(SHADER_FILENAME).toMatch(/\.shader$/);
    expect(src).toMatch(/float4 mainImage\(VertData v_in\) : TARGET\s*\{/);
    // fourni par le gabarit du plugin : ne pas le redéclarer
    expect(src).not.toMatch(/uniform texture2d image|uniform float2 uv_size|sampler_state|technique Draw|struct VertData/);
    expect(src).toContain('image.SampleLevel(textureSampler,');
    expect(src).toContain(`#define SAMPLES ${SAMPLES}`);
    for (let i = 1; i <= 6; i++) {
      expect(src).toContain(`uniform bool Enable_${i}<`);
      expect(src).toContain(`uniform float4 Color_${i}<`);
      expect(src).toContain(`if (Enable_${i} && colorDist(c, Color_${i}.rgb) <= Tolerance) hit = true;`);
    }
    // accolades et parenthèses équilibrées (hors commentaires)
    const code = src.replace(/\/\/.*$/gm, '');
    for (const [o, c] of [['{', '}'], ['(', ')']]) expect(code.split(o).length, o).toBe(code.split(c).length);
    // chaque annotation <...> se referme avant sa valeur par défaut
    expect(code.match(/^uniform /gm)?.length).toBe(code.match(/^> = /gm)?.length);
    // pas de #define terminé par un point-virgule (piège signalé par le README du plugin)
    expect(src).not.toMatch(/^#define .*;\s*$/m);
  });

  it('même formule de distance que l’aperçu', () => {
    expect(src).toContain('return sqrt(LUMA_WEIGHT * dy * dy + dcb * dcb + dcr * dcr);');
    expect(src).toContain('#define LUMA_WEIGHT 0.05');
    expect(src).toContain('floor(float(k) * lh / 8.0 + 0.5)');
  });
});
