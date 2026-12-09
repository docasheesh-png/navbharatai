// THE ONE PLACE A GITHUB SIGN-IN STARTS (2026-12-08).
//
// 🔴 THE BUG THIS ENDS. Two copies of the OAuth start existed: the app-level one in
// `hooks/useGitHubConnect.ts`, and a private copy inside `AgentV3Panel.tsx` (Publish → "I host it
// myself" → Set up → Connect GitHub). The app-level copy learned the native flow (in-app browser,
// device nonce, a ticket returned on the app's own URL scheme); the panel's copy never did. So on the
// phone app the panel navigated its own web view to GitHub with a web return address: the sign-in
// finished on the website (or in an outside browser), and the token never came back to the app. The
// admin's report: "set up button me github me connect nahi ho raha hai".
//
// The class is "two drifted copies of one handshake". Both starters now call `startGithubOauth`, and
// `tests/aGithubSignInStartsInOnePlace.test.ts` fails if any other client file asks for the
// authorize URL again.

import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import {
  beginGithubOauthAttempt, browserStorage, GITHUB_DEVICE_NONCE_KEY, GITHUB_WEB_NONCE_KEY,
} from './githubOauthNonce';

/** The fixed production callback GitHub returns to. The server signs where to send the user next. */
export const GITHUB_OAUTH_REDIRECT_URI = 'https://navbharatai.com/api/github/callback';

/** The state value that tells the server to hand the result back through the app's own URL scheme. */
export const NATIVE_OAUTH_STATE = 'nbai-native';

/** True inside the iOS / Android app shell. Never throws: on the web the plugin answers false. */
export function isNativeShell(): boolean {
  try { return Capacitor.isNativePlatform?.() === true; } catch { return false; }
}

export interface GithubOauthPlan {
  /** The full GitHub authorize URL to open. */
  url: string;
  /** Whether it must open in the in-app browser (true) or replace this page (false). */
  native: boolean;
}

/**
 * Ask the server for a signed authorize URL. Pure of navigation, so it can be tested.
 *
 * • WEB: `state` is this page's address (the server vets it), and the one-time nonce lives in this
 *   tab's session storage, so a planted `#gh_token=` link that cannot know it is refused on return.
 * • NATIVE: `state` is the sentinel and `handoff=device`, so the server returns a short-lived TICKET
 *   on the app's URL scheme — never the token itself — redeemed with a nonce kept in local storage.
 */
export async function planGithubOauth(opts: {
  native: boolean;
  /** The page to come back to on the web. Ignored on native. */
  returnUrl: string;
  origin: string;
  fetchImpl?: typeof fetch;
  now?: number;
}): Promise<GithubOauthPlan> {
  const { native } = opts;
  const doFetch = opts.fetchImpl ?? fetch;
  const now = opts.now ?? Date.now();
  const reqUrl = new URL(`${opts.origin}/api/auth/github/url`);
  reqUrl.searchParams.set('redirect_uri', GITHUB_OAUTH_REDIRECT_URI);
  reqUrl.searchParams.set('state', native ? NATIVE_OAUTH_STATE : opts.returnUrl.split('#')[0]);
  if (native) reqUrl.searchParams.set('handoff', 'device');
  const nonceHeader = native
    ? beginGithubOauthAttempt(browserStorage('local'), GITHUB_DEVICE_NONCE_KEY, now)
    : beginGithubOauthAttempt(browserStorage('session'), GITHUB_WEB_NONCE_KEY, now);

  const response = await doFetch(reqUrl.toString(), { headers: nonceHeader });
  const data = await response.json().catch(() => ({} as Record<string, unknown>));
  if (!response.ok || typeof data?.url !== 'string' || !data.url) {
    // The server's own refusal ("reload and connect again", "update the app") is safe to show.
    const reason = typeof data?.error === 'string' && data.error ? data.error : '';
    throw new Error(reason || 'Could not start GitHub sign-in — please try again.');
  }
  const githubUrl = new URL(data.url);
  if (data.clientId) githubUrl.searchParams.set('client_id', String(data.clientId));
  githubUrl.searchParams.set('redirect_uri', GITHUB_OAUTH_REDIRECT_URI);
  if (data.scope) githubUrl.searchParams.set('scope', String(data.scope));
  if (data.state) githubUrl.searchParams.set('state', String(data.state));
  return { url: githubUrl.toString(), native };
}

/**
 * Open the planned sign-in.
 *
 * NATIVE: the in-app browser (Custom Tab / SFSafariViewController). The app stays underneath; the
 * deep-link listener in App.tsx redeems the ticket, stores the token and closes the browser.
 * WEB: a full-page redirect (a popup is killed by every mobile browser). Inside an iframe the top
 * window navigates, so GitHub is never framed.
 */
export async function openGithubOauth(plan: GithubOauthPlan): Promise<void> {
  if (plan.native) {
    await Browser.open({ url: plan.url, presentationStyle: 'popover' });
    return;
  }
  try {
    if (window.self !== window.top && window.top) { window.top.location.href = plan.url; return; }
  } catch { /* cross-origin parent — fall through to this window */ }
  window.location.href = plan.url;
}

/** Plan and open in one step — what a "Connect GitHub" button calls. */
export async function startGithubOauth(): Promise<GithubOauthPlan> {
  const plan = await planGithubOauth({
    native: isNativeShell(),
    returnUrl: window.location.href,
    origin: window.location.origin,
  });
  await openGithubOauth(plan);
  return plan;
}
