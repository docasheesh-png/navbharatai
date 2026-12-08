// "I HOST IT MYSELF" — which step the user is on, decided from facts (2026-12-08).
//
// 🔴 THE DEAD END THIS ENDS. The screen knew three states and only ever finished one. With GitHub
// connected but the app built here (not imported from GitHub), it said "this app isn't linked to one of
// your own repos yet — import your existing repo" and offered NO button. That was false as well as
// unhelpful: when GitHub is connected, every build already saves the app into a private repo in the
// user's OWN account (the mirror), and the Publish screen already knew it as `deployRepo`. The screen
// read only `ownRepo`, which is set solely for an app imported from the user's repo.
//
// So the decision now uses the same wider fact the backend-deploy card uses, and every state has a
// button that moves the user forward:
//   connect → Connect GitHub
//   save    → Save this app to my GitHub (creates the private repo in their account and pushes)
//   linked  → the repo is shown, with one-tap links to import it on their own host + Save latest
//
// PURE, so every branch is tested without a browser (tests/selfHostSetup.test.ts).

export interface RepoRef { owner: string; repo: string }

export type SelfHostStep =
  | { kind: 'connect' }
  | { kind: 'save' }
  | {
      kind: 'linked';
      owner: string;
      repo: string;
      /** own-repo: edits go to a working branch and reach `baseBranch` by PR. mirror: the repo IS the app. */
      mode: 'own-repo' | 'mirror';
      workBranch?: string;
      baseBranch?: string;
    };

export function selfHostStep(input: {
  ownRepo?: (RepoRef & { workBranch: string; baseBranch: string }) | null;
  deployRepo?: RepoRef | null;
  githubConnected?: boolean;
}): SelfHostStep {
  const own = input.ownRepo;
  if (own && own.owner && own.repo) {
    return { kind: 'linked', owner: own.owner, repo: own.repo, mode: 'own-repo', workBranch: own.workBranch, baseBranch: own.baseBranch };
  }
  const dep = input.deployRepo;
  if (dep && dep.owner.trim() && dep.repo.trim()) {
    return { kind: 'linked', owner: dep.owner.trim(), repo: dep.repo.trim(), mode: 'mirror' };
  }
  return input.githubConnected ? { kind: 'save' } : { kind: 'connect' };
}

const SAFE_PART = /^[A-Za-z0-9_.-]{1,100}$/;

/** The repo's page on GitHub, or '' when the parts are not a plausible owner/name. */
export function repoUrl(owner: string, repo: string): string {
  return SAFE_PART.test(owner) && SAFE_PART.test(repo) ? `https://github.com/${owner}/${repo}` : '';
}

/**
 * Where the user connects this repo on their OWN host. Each opens that host's own "import a Git
 * repository" page in the user's own account; NavBharatAI never sees a deploy credential. Vercel's
 * page takes the repo address directly; the others show the user's repo list to pick from.
 */
export function hostImportLinks(owner: string, repo: string): Array<{ name: string; url: string }> {
  const url = repoUrl(owner, repo);
  if (!url) return [];
  return [
    { name: 'Vercel', url: `https://vercel.com/new/import?s=${encodeURIComponent(url)}` },
    { name: 'Netlify', url: 'https://app.netlify.com/start' },
    { name: 'Cloudflare Pages', url: 'https://dash.cloudflare.com/?to=/:account/pages/new/provider/github' },
    { name: 'Render', url: 'https://dashboard.render.com/select-repo?type=static' },
  ];
}
