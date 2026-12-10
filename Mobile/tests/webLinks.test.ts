import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkTarget } from '../src/ui/webLinks.ts';

const SITE = 'https://momento.hexarch.org';

test('the page itself, with its language, theme or a heading, stays in the page', () => {
  assert.deepEqual(linkTarget(`${SITE}/terms?lang=ar&theme=dark`, '/terms', SITE), { kind: 'here' });
  assert.deepEqual(linkTarget(`${SITE}/terms#cookies`, '/terms', SITE), { kind: 'here' });
  assert.deepEqual(linkTarget(`${SITE}/terms/`, '/terms', SITE), { kind: 'here' });
});

test('Privacy from Terms (and back) opens the app screen, not a browser tab (Audit #1 appendix)', () => {
  assert.deepEqual(linkTarget(`${SITE}/privacy`, '/terms', SITE), { kind: 'app', href: '/privacy' });
  assert.deepEqual(linkTarget(`${SITE}/terms?lang=hi`, '/privacy', SITE), { kind: 'app', href: '/terms' });
});

test('the site home ("Back to Momento") and other sites go to the browser', () => {
  assert.deepEqual(linkTarget(`${SITE}/`, '/terms', SITE), { kind: 'out' });
  assert.deepEqual(linkTarget('https://example.com/terms', '/terms', SITE), { kind: 'out' });
  assert.deepEqual(linkTarget(`${SITE}.evil.com/privacy`, '/terms', SITE), { kind: 'out' });
});
