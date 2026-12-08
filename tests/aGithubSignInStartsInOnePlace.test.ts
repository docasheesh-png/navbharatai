// A GITHUB SIGN-IN STARTS IN ONE PLACE (2026-12-08).
//
// The admin's report: in NavBharatAI Pro, Publish → "I host it myself" → Set up does not connect
// GitHub. Root cause: the Pro panel kept a PRIVATE copy of the OAuth start that knew only the web half,
// while the app-level copy had learned the phone app's in-app-browser + ticket flow. On the phone the
// panel's copy navigated the app's own web view to GitHub with a web return address, so the token
// never came back. The class is "a second copy of the handshake drifts"; this file fails when a new
// copy appears, and pins what the one copy does on each platform.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('@capacitor/browser', () => ({ Browser: { open: vi.fn(async () => {}) } }));

import { planGithubOauth, NATIVE_OAUTH_STATE, GITHUB_OAUTH_REDIRECT_URI } from '../src/lib/githubOauthStart';
import { GITHUB_NONCE_HEADER } from '../src/lib/githubOauthNonce';

const ROOT = process.cwd();
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'node_modules') walk(p, out); }
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

describe('only one client file asks for the GitHub authorize URL', () => {
  it('every caller of /api/auth/github/url outside the server is the shared starter', () => {
    const callers = walk(join(ROOT, 'src'))
      .filter((p) => !relative(ROOT, p).startsWith('src/server/'))
      .filter((p) => readFileSync(p, 'utf8').includes('/api/auth/github/url'))
      .map((p) => relative(ROOT, p));
    expect(callers).toEqual(['src/lib/githubOauthStart.ts']);
  });

  it('both "Connect GitHub" starters go through it', () => {
    expect(readFileSync(join(ROOT, 'src/hooks/useGitHubConnect.ts'), 'utf8')).toContain('planGithubOauth(');
    const panel = readFileSync(join(ROOT, 'src/components/agentv3/AgentV3Panel.tsx'), 'utf8');
    expect(panel).toContain('startGithubOauth()');
    expect(panel).not.toContain('window.location.href = githubUrl');
  });
});

describe('planGithubOauth — what each platform asks the server for', () => {
  const store: Record<string, string> = {};
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    const mem = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
    vi.stubGlobal('window', { sessionStorage: mem, localStorage: mem });
  });

  function server(body: unknown, status = 200) {
    const calls: Array<{ url: URL; headers: Record<string, string> }> = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url: new URL(url), headers: (init?.headers ?? {}) as Record<string, string> });
      return new Response(JSON.stringify(body), { status });
    }) as typeof fetch;
    return { calls, fetchImpl };
  }
  const OK = { url: 'https://github.com/login/oauth/authorize?x=1', clientId: 'cid', scope: 'repo workflow', state: 'signed' };

  it('THE PHONE APP (the reported case): native sentinel, device handoff, a nonce — never a web return address', async () => {
    const s = server(OK);
    const plan = await planGithubOauth({ native: true, returnUrl: 'capacitor://localhost/app#x', origin: 'https://navbharatai.com', fetchImpl: s.fetchImpl });
    const asked = s.calls[0];
    expect(asked.url.searchParams.get('state')).toBe(NATIVE_OAUTH_STATE);
    expect(asked.url.searchParams.get('handoff')).toBe('device');
    expect(asked.headers[GITHUB_NONCE_HEADER]).toMatch(/.+/);
    expect(plan.native).toBe(true);
  });

  it('the web: this page (without its #fragment) as the return, a tab nonce, no device handoff', async () => {
    const s = server(OK);
    const plan = await planGithubOauth({ native: false, returnUrl: 'https://navbharatai.com/pro#gh_token=old', origin: 'https://navbharatai.com', fetchImpl: s.fetchImpl });
    const asked = s.calls[0];
    expect(asked.url.searchParams.get('state')).toBe('https://navbharatai.com/pro');
    expect(asked.url.searchParams.get('handoff')).toBeNull();
    expect(asked.headers[GITHUB_NONCE_HEADER]).toMatch(/.+/);
    const url = new URL(plan.url);
    expect(url.searchParams.get('client_id')).toBe('cid');
    expect(url.searchParams.get('redirect_uri')).toBe(GITHUB_OAUTH_REDIRECT_URI);
    expect(url.searchParams.get('state')).toBe('signed');
    expect(plan.native).toBe(false);
  });

  it('a refusal surfaces the server\'s own reason instead of a silent no-op', async () => {
    const s = server({ error: 'Please reload NavBharatAI and connect GitHub again.' }, 400);
    await expect(planGithubOauth({ native: false, returnUrl: 'https://navbharatai.com/', origin: 'https://navbharatai.com', fetchImpl: s.fetchImpl }))
      .rejects.toThrow('Please reload NavBharatAI and connect GitHub again.');
  });
});
