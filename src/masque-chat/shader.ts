// Génère le fichier .shader pour le plugin OBS « obs-shaderfilter » (fork exeldro, 2.x), filtre « Shader défini par l'utilisateur ».
// Le plugin enveloppe ce texte dans son gabarit : `image`, `textureSampler` (linéaire, bord transparent), `uv_size`,
// `VertData` et la technique Draw sont fournis ; on n'écrit que les réglages (uniform) et mainImage.
//
// L'algorithme est le même que algorithm.ts (aperçu de la page), constantes comprises : garder les deux alignés.

import { hexToRgb, LUMA_WEIGHT } from './color';
import { BG_TAPS, BLUR_X, MODES, ROWS, SAMPLES, WINDOW, type MaskSettings } from './algorithm';
import { MAX_COLORS } from './presets';

export const SHADER_FILENAME = 'masque-chat-dofus.shader';

const f = (n: number) => {
  const s = (Math.round(n * 10000) / 10000).toString();
  return s.includes('.') ? s : s + '.0';
};
const float4 = (hex: string) => { const c = hexToRgb(hex); return `{${f(c.r)}, ${f(c.g)}, ${f(c.b)}, 1.0}`; };
const str = (s: string) => s.replace(/["\\\n\r]/g, ' ');
const clampInt = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

export function generateShader(s: MaskSettings): string {
  const slots = Array.from({ length: MAX_COLORS }, (_, i) => s.colors[i] ?? { hex: '#000000', on: false, label: 'libre' });
  const colorUniforms = slots.map((c, i) => {
    const n = i + 1;
    return `uniform bool Enable_${n}<
    string label = "Cacher la couleur ${n} (${str(c.label)})";
    string group = "Couleurs à cacher";
> = ${c.on ? 'true' : 'false'};
uniform float4 Color_${n}<
    string label = "Couleur ${n} (${str(c.label)}, ${c.hex.toLowerCase()})";
    string group = "Couleurs à cacher";
> = ${float4(c.hex)};`;
  }).join('\n');
  const isTarget = slots.map((_, i) => `    if (Enable_${i + 1} && colorDist(c, Color_${i + 1}.rgb) <= Tolerance) hit = true;`).join('\n');
  const half = (ROWS - 1) / 2;
  const rowCalls = Array.from({ length: ROWS }, (_, j) => `    float h${j} = min(rowHits(p, ${j - half}, lh), cap);`).join('\n');
  const windows = Array.from({ length: ROWS - WINDOW + 1 }, (_, j) => Array.from({ length: WINDOW }, (_, k) => `h${j + k}`).join(' + '));
  const score = windows.slice(1).reduce((acc, w) => `max(${acc}, ${w})`, windows[0]);
  const modeOptions = MODES.map((m) => `    int option_${m.value}_value = ${m.value};\n    string option_${m.value}_label = "${m.label}";`).join('\n');

  return `// Masque de chat Dofus : cache les lignes du chat écrites dans certaines couleurs (messages privés, guilde, alliance...).
// Généré par https://overlay-songes.vercel.app/masque-chat — réglages de la page repris comme valeurs par défaut.
//
// Plugin : obs-shaderfilter (fork exeldro, version 2.x). Filtre « User-defined shader » / « Shader défini par l'utilisateur »,
// case « Load shader text from file » cochée, ce fichier choisi. Ne PAS cocher « Use Effect File (.effect) ».
//
// Mise en place conseillée (mode « couche par-dessus », par défaut) :
//   1. Garde ta capture de jeu telle quelle.
//   2. Ajoute au-dessus une COPIE de la capture (clic droit > Copier, puis Coller (référence)), rognée sur la zone du chat
//      (filtre Rogner/Remplir, ou Alt + glisser sur les bords).
//   3. Mets ce filtre sur la copie : elle devient transparente partout, sauf une bande sur chaque ligne à cacher.
//   4. Place la copie pile sur le chat d'origine (même position, même taille).
// Coût : ${ROWS} × ${SAMPLES} lectures par pixel. Sur une zone de chat rognée, c'est peu pour une carte graphique ;
// sur une image 1080p entière, beaucoup plus (à éviter). Baisser SAMPLES (ex. 32) allège, au prix de la précision.
//
// Limites : la décision se prend rangée par rangée, sur toute la largeur de la source ; un message coupé sur plusieurs
// lignes est caché en entier (les lignes suivantes ont la même couleur) ; une ligne d'une autre couleur qui contient un
// pseudo ou un objet dans une couleur ciblée peut être cachée aussi ; le texte anti-aliasé est rattrapé par la tolérance.

#define ROWS_HALF ${(ROWS - 1) / 2}
#define ROWS_COUNT ${f(ROWS)}
#define SAMPLES ${SAMPLES}
#define BG_TAPS ${BG_TAPS}
#define BLUR_X ${BLUR_X}
#define LUMA_WEIGHT ${f(LUMA_WEIGHT)}

uniform string notes<
    string widget_type = "info";
> = "Masque de chat Dofus. Reglages faits sur overlay-songes.vercel.app/masque-chat. Pose la copie rognee du chat pile sur le chat d'origine.";

uniform int Mode<
    string label = "Mode";
    string widget_type = "select";
${modeOptions}
> = ${clampInt(s.mode, 0, MODES.length - 1)};

${colorUniforms}

uniform float Tolerance<
    string label = "Tolérance de couleur";
    string widget_type = "slider";
    float minimum = 0.0;
    float maximum = 0.25;
    float step = 0.002;
> = ${f(s.tolerance)};
uniform int Line_Height<
    string label = "Hauteur d'une ligne (px)";
    string widget_type = "slider";
    int minimum = 4;
    int maximum = 80;
    int step = 1;
> = ${clampInt(s.lineHeight, 4, 80)};
uniform int Min_Hits<
    string label = "Pixels colorés pour cacher la ligne";
    string widget_type = "slider";
    int minimum = 1;
    int maximum = 100;
    int step = 1;
> = ${clampInt(s.minHits, 1, 100)};
uniform float4 Fill_Color<
    string label = "Couleur de remplissage (couleur fixe, et repli du fond auto)";
> = ${float4(s.fill)};
uniform float Bg_Max_Luma<
    string label = "Fond auto : luminosité max d'un pixel de fond";
    string widget_type = "slider";
    float minimum = 0.0;
    float maximum = 1.0;
    float step = 0.01;
> = ${f(s.bgMaxLuma)};

// Distance luminosité / chrominance (Y, Cb, Cr Rec. 709) : la teinte compte beaucoup, la luminosité peu (LUMA_WEIGHT).
float colorDist(float3 a, float3 b)
{
    float ya = dot(a, float3(0.2126, 0.7152, 0.0722));
    float yb = dot(b, float3(0.2126, 0.7152, 0.0722));
    float dy = ya - yb;
    float dcb = ((a.b - ya) - (b.b - yb)) * 0.5389;
    float dcr = ((a.r - ya) - (b.r - yb)) * 0.635;
    return sqrt(LUMA_WEIGHT * dy * dy + dcb * dcb + dcr * dcr);
}

bool isTarget(float3 c)
{
    bool hit = false;
${isTarget}
    return hit;
}

float lumaOf(float3 c)
{
    return dot(c, float3(0.2126, 0.7152, 0.0722));
}

// Lit le pixel (x, y) au centre du texel ; hors de l'image : transparent (bord du sampler).
float4 tap(float2 p)
{
    return image.SampleLevel(textureSampler, (p + float2(0.5, 0.5)) / uv_size, 0.0);
}

// Fond auto : somme des pixels de fond d'une rangée de l'interligne (rgb) et leur nombre (a).
float4 bgRow(float2 p, float dy, float lh)
{
    float4 acc = float4(0.0, 0.0, 0.0, 0.0);
    [loop] for (int j = -BG_TAPS; j <= BG_TAPS; j++) {
        float4 c = tap(float2(p.x + floor(float(j) * lh * 0.5 + 0.5), p.y + dy));
        if (c.a > 0.5 && lumaOf(c.rgb) <= Bg_Max_Luma && !isTarget(c.rgb)) {
            acc += float4(c.rgb, 1.0);
        }
    }
    return acc;
}

// Nombre de pixels ciblés sur la rangée p.y + k × hauteur / 8, échantillonnée sur toute la largeur
// (décalée d'un neuvième de pas selon k, pour que les rangées voisines tombent sur d'autres colonnes).
float rowHits(float2 p, int k, float lh)
{
    float yy = p.y + floor(float(k) * lh / 8.0 + 0.5);
    float hits = 0.0;
    [loop] for (int i = 0; i < SAMPLES; i++) {
        float xx = floor(((float(i) + float(k + ROWS_HALF) / ROWS_COUNT) / float(SAMPLES)) * uv_size.x);
        float4 c = tap(float2(xx, yy));
        if (c.a > 0.5 && isTarget(c.rgb)) {
            hits += 1.0;
        }
    }
    return hits;
}

float4 mainImage(VertData v_in) : TARGET
{
    float2 p = floor(v_in.uv * uv_size);
    float lh = float(Line_Height);

    // 1. Pixels ciblés sur 9 rangées autour du pixel ; la meilleure fenêtre de ${WINDOW} rangées consécutives décide.
    float cap = ceil(float(Min_Hits) / 3.0);   // une rangée seule ne suffit pas : il en faut au moins 3
${rowCalls}
    float score = ${score};

    // 2. Ligne gardée : couche transparente, ou image d'origine.
    if (score < float(Min_Hits)) {
        if (Mode <= 2) {
            return float4(0.0, 0.0, 0.0, 0.0);
        }
        return tap(p);
    }

    // 3. Ligne cachée.
    if (Mode == 0 || Mode == 3) {
        float4 acc = bgRow(p, floor(-lh + 0.5), lh) + bgRow(p, floor(-lh * 0.5 + 0.5), lh)
                   + bgRow(p, floor(lh * 0.5 + 0.5), lh) + bgRow(p, floor(lh + 0.5), lh);
        if (acc.a > 0.0) {
            return float4(acc.rgb / acc.a, 1.0);
        }
        return float4(Fill_Color.rgb, 1.0);
    }
    if (Mode == 1) {
        return float4(Fill_Color.rgb, 1.0);
    }
    if (Mode == 2) {
        float4 sum = float4(0.0, 0.0, 0.0, 0.0);
        float n = 0.0;
        [loop] for (int by = -2; by <= 2; by++) {
            [loop] for (int bx = -BLUR_X; bx <= BLUR_X; bx++) {
                float4 c = tap(p + float2(floor(float(bx) * lh / 3.0 + 0.5), floor(float(by) * lh / 4.0 + 0.5)));
                sum += float4(c.rgb * c.a, c.a);
                n += 1.0;
            }
        }
        if (sum.a > 0.0) {
            return float4(sum.rgb / sum.a, sum.a / n);
        }
        return float4(0.0, 0.0, 0.0, 0.0);
    }
    return float4(0.0, 0.0, 0.0, 0.0);
}
`;
}
