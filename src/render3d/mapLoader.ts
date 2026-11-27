import type { BramblesMapData, TileSchema } from './types';

function normalizeBaseUrl(baseUrl: string): string {
  if (!baseUrl || baseUrl === '/') {
    return '';
  }
  return baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

export async function loadBramblesData(
  baseUrl = '',
): Promise<{ schema: TileSchema; map: BramblesMapData }> {
  const prefix = normalizeBaseUrl(baseUrl);
  const [schema, map] = await Promise.all([
    fetchJson<TileSchema>(`${prefix}/data/schemas/tiles.json`),
    fetchJson<BramblesMapData>(`${prefix}/data/generated/the-brambles.map.json`),
  ]);
  return { schema, map };
}
