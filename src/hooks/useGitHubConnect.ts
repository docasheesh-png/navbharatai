// useGitHubConnect — the GitHub OAuth connect / disconnect / fetch slice, lifted out of the App.tsx
// God component (P3.1, behavior-preserving). Owns connectGitHub (start the OAuth handshake + redirect),
// disconnectGitHub (clear the local GitHub connection), fetchGitHubUser (load the authed user then its
// repos), and fetchUserRepos. Code moved BYTE-IDENTICAL — pure relocation, zero logic change. Deps are
// injected; App.tsx destructures the SAME identifiers back, so every JSX/effect caller is unchanged.

import { clearGithubConnection } from '../lib/githubTokenStore';
import { GITHUB_OAUTH_REDIRECT_URI, isNativeShell, openGithubOauth, planGithubOauth } from '../lib/githubOauthStart';
export interface GitHubConnectDeps {
  activeView: any;
  currentSessionId: string;
  setGithubRedirectingMessage: (v: any) => void;
  setGithubDebugData: (v: any) => void;
  setIsGHSyncing: (v: any) => void;
  setGithubUser: (v: any) => void;
  setRepositories: (v: any) => void;
  setGithubToken: (v: any) => void;
  addLog: (message: string, level?: any) => void;
}

export function useGitHubConnect(deps: GitHubConnectDeps) {
  const {
    activeView, currentSessionId,
    setGithubRedirectingMessage, setGithubDebugData, setIsGHSyncing, setGithubUser, setRepositories,
    setGithubToken, addLog,
  } = deps;

  const connectGitHub = async () => {
    // Save current view state before starting GitHub OAuth
    const returnPath = {
      activeView: activeView,
      currentSessionId: currentSessionId,
      timestamp: Date.now()
    };
    localStorage.setItem('github_oauth_return_state', JSON.stringify(returnPath));
    // Save the specific IDE panel to activate on mount
    localStorage.setItem('github_oauth_return_active_screen', 'git');

    // NATIVE (Capacitor) app: OAuth must open in an IN-APP browser and return via the app's custom URL
    // scheme, or the user is stranded on the website in an external browser. The handshake itself —
    // state, nonce, device handoff, URL — lives in ONE module (lib/githubOauthStart.ts) so no second
    // "Connect GitHub" button can drift away from it again (the Publish → Set up bug, 2026-12-08).
    const isNative = isNativeShell();

    setGithubRedirectingMessage('Opening GitHub authorization popup... Please wait or verify your browser popup block settings.');

    try {
      addLog('Initiating secure GitHub OAuth handshake...', 'info');
      const plan = await planGithubOauth({ native: isNative, returnUrl: window.location.href, origin: window.location.origin });

      // Populate diagnosis details for in-app floating overlay popup debug representation
      setGithubDebugData({
        oauthUrl: plan.url,
        redirectUri: GITHUB_OAUTH_REDIRECT_URI,
        currentDomain: window.location.origin,
        callbackUrl: GITHUB_OAUTH_REDIRECT_URI
      });

      addLog('Redirecting to GitHub for secure authentication...', 'info');
      setGithubRedirectingMessage('Opening GitHub… Please wait.');

      if (isNative) {
        // In-app browser. On success the callback deep-links back via com.navbharat.ai://github-callback,
        // which App.tsx's appUrlOpen listener catches (it stores the token and closes this browser).
        try {
          await openGithubOauth(plan);
        } catch (e: any) {
          addLog(`Could not open the in-app browser: ${e?.message || e}`, 'error');
          setGithubRedirectingMessage('Could not open GitHub. Please try again.');
        }
        return;
      }

      setTimeout(() => { void openGithubOauth(plan); }, 600);
    } catch (err: any) {
      addLog(`Failed to initiate GitHub OAuth: ${err.message}`, 'error');
      setGithubRedirectingMessage(`Authentication Flow Failed: ${err.message}`);
    }
  };

  const disconnectGitHub = () => {
    setGithubToken(null);
    setGithubUser(null);
    setRepositories([]);
    clearGithubConnection(); // gh_token + gh_token_signal + gh_owner_uid
    addLog('GitHub account disconnected.', 'info');
  };

  const fetchGitHubUser = async (token: string) => {
    setIsGHSyncing(true);
    try {
      const response = await fetch('/api/github/user', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) throw new Error('Failed to fetch user');
      const user = await response.json();
      setGithubUser(user);
      fetchUserRepos(token);
    } catch (err: any) {
      addLog(`GitHub user fetch failed: ${err.message}`, 'error');
      if (err.message.includes('401')) disconnectGitHub();
    } finally {
      setIsGHSyncing(false);
    }
  };

  const fetchUserRepos = async (token: string) => {
    setIsGHSyncing(true);
    try {
      const response = await fetch('/api/github/repos', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) throw new Error('Failed to fetch repos');
      const repos = await response.json();
      setRepositories(repos);
    } catch (err: any) {
      addLog(`Failed to load repositories: ${err.message}`, 'error');
    } finally {
      setIsGHSyncing(false);
    }
  };
  return { connectGitHub, disconnectGitHub, fetchGitHubUser, fetchUserRepos };
}
