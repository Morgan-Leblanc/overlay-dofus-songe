// Lignes de chat pour les tests : formats supposés de Dofus 3 (voir docs/overlay-farm.md) et lectures bruitées de
// l'OCR (accents perdus, l/1, O/0, apostrophes changées en guillemets, espaces en trop). À compléter avec les vraies
// captures de Morgan.
import type { FarmItem } from './model';

const it = (id: number, name: string, cat: FarmItem['cat'] = 'res'): FarmItem =>
  ({ id, name, level: 1, img: '', cat, count: 0, goal: 0, lastGain: null });

export const BLE = it(289, 'Blé');
export const FRENE = it(303, 'Bois de Frêne');
export const FRENE_SEUL = it(9001, 'Frêne');
export const ORTIE = it(421, 'Ortie');
export const RAPPEL = it(548, 'Potion de Rappel', 'cons');
export const POTION_MINI = it(9002, 'Potion de Mini Soin', 'cons');
export const ITEMS = [BLE, FRENE, ORTIE, RAPPEL];

/** [ligne lue, item attendu (ou null), quantité] */
export const GAIN_LINES: [string, FarmItem | null, number][] = [
  ["Vous avez obtenu 12 'Blé'.", BLE, 12],
  ['Vous avez obtenu 12 « Blé ».', BLE, 12],
  ['[14:02] Vous avez obtenu 3 [Bois de Frêne].', FRENE, 3],
  ['Vous avez récolté 7 Ortie.', ORTIE, 7],
  ['Vous avez recolte 7 0rtie', ORTIE, 7],
  ['+5 Blé', BLE, 5],
  ['Vous avez obtenu 1 Potion de Rappel.', RAPPEL, 1],
  ['Vous avez obtenu Potion de Rappel x 2', RAPPEL, 2],
  ['Vous avez obtenu Bois de Frene (x4)', FRENE, 4],
  ['Vous avez obtenu : 6 x Blé', BLE, 6],
  // bruit OCR : « l2 » pour 12, accents et apostrophes perdus, mot collé
  ['Vous avez obtenu l2 "Ble".', BLE, 12],
  ['Vous avez ohtenu 3 Bois deFrene', FRENE, 3],
  ['[l4:O2] Vous avez obtenu 9 Bois de Fréne', FRENE, 9],
  ['Vous avez obtenu une Potion de Rappel', RAPPEL, 1],
  // pas un gain
  ["Vous avez perdu 1 'Potion de Rappel'.", null, 0],
  ['Vous avez vendu 100 Blé pour 1 200 kamas.', null, 0],
  ['Vous avez obtenu 3 Graine de Lin.', null, 0],
  ['Le Blé est prêt à être récolté', null, 0],
  ['Bonjour tout le monde', null, 0],
];

/** Un chat de 6 lignes qui défile ; en tête, ce qui était déjà là à l'ouverture. */
export const CHAT_START = [
  '[14:00] (Commerce) Vendeur : vends 1000 Blé pas cher',
  '[14:00] Vous avez obtenu 4 Blé.',
  '[14:01] Ami : tu viens farmer ?',
  '[14:01] Vous avez obtenu 2 Bois de Frêne.',
];
