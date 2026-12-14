// A public assistant page (src/server/lib/assistantCatalog.ts, /ai/<slug>) links here with
// ?assistant=<id>&source=seo. The id is the assistant's ViewType; this module only decides whether the
// address names one. PURE: no React, no window.

const ID = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;

/** The assistant id an address asks for, or null. `known` is the set of assistants this app can open. */
export function readAssistantRequest(search: string, known: ReadonlySet<string>): string | null {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  let q: URLSearchParams;
  try { q = new URLSearchParams(raw); } catch { return null; }
  const id = String(q.get('assistant') || '');
  if (!ID.test(id) || id.length > 40) return null;
  return known.has(id) ? id : null;
}

/** The same address without the entry parameters, so a reload or a share does not reopen the assistant. */
export function withoutAssistantRequest(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('assistant');
  url.searchParams.delete('source');
  return `${url.pathname}${url.search}${url.hash}`;
}
