// Q-3802, report 2623 (2026-12-08, "Create a instagram like app"). FEATURE_COVERAGE said "List / items has NO visible
// control" about an app whose home screen is a feed. The probe knew one shape of list: ul / ol / li / role="list".
// A list is repetition, whatever tags carry it. Reversion: make `rendersAListSurface` return only the first line's
// check and the feed, table and card cases fail.
import { describe, it, expect } from 'vitest';
import { checkFeaturePresence, rendersAListSurface } from '../src/server/AgentV3/FeaturePresence';

const page = (body: string) => `<!doctype html><html><body><div id="root"><header><input type="search" placeholder="Search"><button>Home</button><button>New post</button></header>${body}</div></body></html>`;
const post = (n: number) => `<article class="rounded border"><img alt="photo ${n}"><p>caption ${n}</p><button>Like</button></article>`;
const card = (n: number) => `<div class="post-card rounded shadow"><p>caption ${n}</p><button>Like</button></div>`;

describe('a list is repetition, whatever tags it is built from', () => {
  it.each([
    ['list tags', '<ul><li>a</li></ul>'],
    ['a feed of articles', post(1) + post(2)],
    ['role="feed"', `<div role="feed">${post(1)}</div>`],
    ['rows of a table', '<table><tr><th>Name</th></tr><tr><td>A</td></tr></table>'],
    ['ARIA rows', '<div role="row">a</div><div role="row">b</div>'],
    ['three cards with the same class', card(1) + card(2) + card(3)],
  ])('%s', (_name, body) => {
    expect(rendersAListSurface(page(body).toLowerCase())).toBe(true);
  });
  it.each([
    ['one article is a page', post(1)],
    ['two cards are not yet a list', card(1) + card(2)],
    ['three different cards', '<div class="hero-card">a</div><div class="price-card">b</div><div class="info-card">c</div>'],
    ['a class that only contains the letters', '<div class="discard">a</div><div class="discard">b</div><div class="discard">c</div>'],
    ['a form and buttons', '<form><input placeholder="Name"><button>Save</button></form>'],
  ])('not a list: %s', (_name, body) => {
    expect(rendersAListSurface(page(body).toLowerCase())).toBe(false);
  });
});

describe("the report's case: a feed asked for, a feed shown", () => {
  // Search is asked for and shown, so the capture has a control-backed witness and a missing list can be judged.
  const prompt = 'Create a instagram like app with a feed of posts and search';
  it('a feed of post cards is not reported missing', () => {
    const r = checkFeaturePresence(prompt, page(post(1) + post(2) + post(3)));
    expect(r.missing).not.toContain('List / items');
    expect(r.probes.find((p) => p.feature === 'list')).toMatchObject({ present: true, via: 'control' });
  });
  it('an empty feed that says "No posts yet" counts as prose, not as a control', () => {
    const r = checkFeaturePresence(prompt, page('<p>No posts yet</p>'));
    expect(r.probes.find((p) => p.feature === 'list')).toMatchObject({ present: true, via: 'text' });
  });
  it.each(['No photos yet', 'No saved posts yet', 'No messages yet'])('an empty state about a collection counts: %s', (line) => {
    const r = checkFeaturePresence(prompt, page(`<p>${line}</p>`));
    expect(r.probes.find((p) => p.feature === 'list')).toMatchObject({ present: true, via: 'text' });
  });
  it.each(['No account yet? Sign up', 'No internet yet', 'There is no rush yet'])('a sentence about one thing does not: %s', (line) => {
    const r = checkFeaturePresence(prompt, page(`<p>${line}</p>`));
    expect(r.missing).toContain('List / items');
  });
  it('a page with no list and no empty state is still reported', () => {
    const r = checkFeaturePresence(prompt, page('<main><h1>Welcome</h1><button>Add post</button></main>'));
    expect(r.missing).toContain('List / items');
  });
});
