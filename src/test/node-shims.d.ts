// Le projet n'embarque pas @types/node : juste ce que les tests lisent sur le disque (images de référence).
declare module 'node:fs' {
  export function readFileSync(path: string | URL): Uint8Array;
}
declare module 'node:zlib' {
  export function inflateSync(data: Uint8Array): Uint8Array;
}
