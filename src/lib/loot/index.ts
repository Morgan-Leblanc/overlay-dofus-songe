// Le moteur de butin de la fenêtre de fin de combat (« Combat terminé »), commun au Farm et aux Songes :
//  - engine.ts : pixels et OCR en fonctions pures (fenêtre quel que soit le thème, repères, lignes, icônes) ;
//  - follower.ts : une seule lecture comptée par combat ;
//  - reader.ts : branchement navigateur (canvas, Tesseract, icônes DofusDB), cache des captures immobiles ;
//  - watch.ts : le suivi à chaque capture, utilisé tel quel par les deux overlays.
export * from './engine';
export * from './follower';
export * from './reader';
export * from './watch';
