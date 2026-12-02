// fetch simulé pour les pages du site : une réponse par « MÉTHODE /chemin » (préfixe), et le journal des appels.

type Reply = unknown | { status: number; body?: unknown } | (() => unknown);
interface Call { method: string; url: string; body?: unknown }

export function mockApi(routes: Record<string, Reply>) {
  const calls: Call[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input), method = init?.method || 'GET';
    let body: unknown = init?.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { /* brut */ } }
    calls.push({ method, url, body });
    const key = Object.keys(routes).find((k) => { const [m, p] = k.split(' '); return m === method && url.startsWith(p); });
    if (!key) return new Response(JSON.stringify({ error: 'route non simulée' }), { status: 500 });
    let r = routes[key];
    if (typeof r === 'function') r = (r as () => unknown)();
    if (r instanceof Error) throw r;
    const withStatus = r && typeof r === 'object' && 'status' in r ? (r as { status: number; body?: unknown }) : { status: 200, body: r };
    return new Response(JSON.stringify(withStatus.body ?? {}), { status: withStatus.status });
  });
  return calls;
}

export const DESIGNS = [
  { id: 'a', name: 'Œuf rouge', author: 'Alice', back: '/a.png', front: null },
  { id: 'b', name: 'Œuf vert', author: 'Bob', back: '/b.png', front: '/b-front.png' },
  { id: 'c', name: 'Œuf bleu', author: 'Chloé', back: '/c.png' },
  { id: 'd', name: 'Œuf noir', author: 'Dan', back: '/d.png' },
];
