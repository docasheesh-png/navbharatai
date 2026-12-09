// "I HOST IT MYSELF" — every state has a way forward (2026-12-08, admin report: the Set up button did
// not connect GitHub). With GitHub connected the screen used to end in a paragraph with no button,
// although the app was usually already in a repo of the user's own (`deployRepo`).
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { selfHostStep, hostImportLinks, repoUrl } from '../src/components/agentv3/selfHostSetup';
import { HostingChooser } from '../src/components/agentv3/HostingChooser';
import { pushSavedLine } from '../src/components/agentv3/pushAppFeedback';

const OWN = { owner: 'asha', repo: 'shop', workBranch: 'navbharatai/work', baseBranch: 'main' };

describe('selfHostStep', () => {
  it('not connected, no repo → connect', () => {
    expect(selfHostStep({ githubConnected: false })).toEqual({ kind: 'connect' });
  });
  it('THE DEAD END: connected, app built here, not yet in their GitHub → save (a button, not a paragraph)', () => {
    expect(selfHostStep({ githubConnected: true, ownRepo: null, deployRepo: null })).toEqual({ kind: 'save' });
  });
  it('connected and the build already saved it to their account (mirror) → linked, not "import your repo"', () => {
    expect(selfHostStep({ githubConnected: true, deployRepo: { owner: 'asha', repo: 'nbai-shop' } }))
      .toEqual({ kind: 'linked', owner: 'asha', repo: 'nbai-shop', mode: 'mirror' });
  });
  it('an imported own repo wins and keeps its branches', () => {
    expect(selfHostStep({ githubConnected: true, ownRepo: OWN, deployRepo: { owner: 'asha', repo: 'other' } }))
      .toMatchObject({ kind: 'linked', repo: 'shop', mode: 'own-repo', workBranch: 'navbharatai/work', baseBranch: 'main' });
  });
  it('a blank repo fact is not a repo', () => {
    expect(selfHostStep({ githubConnected: true, deployRepo: { owner: ' ', repo: '' } })).toEqual({ kind: 'save' });
  });
});

describe('host links', () => {
  it('name the repo for the host that takes it, and open only https pages', () => {
    const links = hostImportLinks('asha', 'shop');
    expect(links.map((l) => l.name)).toEqual(['Vercel', 'Netlify', 'Cloudflare Pages', 'Render']);
    expect(links[0].url).toContain(encodeURIComponent('https://github.com/asha/shop'));
    for (const l of links) expect(l.url.startsWith('https://')).toBe(true);
  });
  it('refuse an owner/repo that is not a plausible GitHub name', () => {
    expect(repoUrl('a/b', 'c')).toBe('');
    expect(hostImportLinks('x', 'javascript:alert(1)')).toEqual([]);
  });
});

describe('the screen itself', () => {
  const render = (extra: Record<string, unknown>) => renderToStaticMarkup(
    React.createElement(HostingChooser, {
      providers: [{ id: 'firebase', name: 'Firebase Hosting', configured: true, requirement: '' }],
      onDeploy: () => {}, onClose: () => {}, busy: false, initialView: 'selfhost',
      workspaceId: 'ws1', authedFetch: async () => new Response('{}'), onConnectGitHub: () => {},
      ...extra,
    }),
  );
  it('not connected → a working Connect GitHub button', () => {
    const html = render({ githubConnected: false });
    expect(html).toContain('Connect GitHub');
    expect(html).not.toContain('Opening GitHub');
  });
  it('a sign-in in flight says so, and a refusal is shown', () => {
    const html = render({ githubConnected: false, githubConnecting: true, githubConnectError: 'Please update the app.' });
    expect(html).toContain('Opening GitHub…');
    expect(html).toContain('Please update the app.');
  });
  it('connected, no repo → "Save this app to my GitHub" — the old dead-end text is gone', () => {
    const html = render({ githubConnected: true });
    expect(html).toContain('Save this app to my GitHub');
    expect(html).not.toContain('isn&#x27;t linked to one of your own repos yet');
    expect(html).not.toContain('paste its URL');
  });
  it('linked → the repo, the host links and Save latest version', () => {
    const html = render({ githubConnected: true, deployRepo: { owner: 'asha', repo: 'nbai-shop' } });
    expect(html).toContain('asha/nbai-shop');
    expect(html).toContain('Vercel');
    expect(html).toContain('View repo on GitHub');
    expect(html).toContain('Save latest version');
  });
});

describe('pushSavedLine names the next step of the screen it is on', () => {
  it('self-host points at the host links, never at a backend button that screen lacks', () => {
    const line = pushSavedLine({ fullName: 'asha/shop', pushedBranch: 'main', mode: 'created' }, 'selfhost');
    expect(line).toContain('import this repo on your own host');
    expect(line).not.toContain('deploy the backend');
  });
});
