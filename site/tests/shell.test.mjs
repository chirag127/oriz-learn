// Build-output check: the hub home uses the shared kit shell (header, sidebar, cards, footer).
// Run after `pnpm build`. Fails when out/index.html is missing.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const file = new URL('../out/index.html', import.meta.url);

function html() {
  assert.ok(existsSync(file), 'out/index.html missing: run pnpm build first');
  return readFileSync(file, 'utf8');
}

function section(src, tag) {
  const start = src.indexOf(`<${tag}`);
  assert.ok(start >= 0, `<${tag}> not found`);
  const end = src.indexOf(`</${tag}>`, start);
  return src.slice(start, end);
}

test('header has no pill buttons and is not sticky', () => {
  const header = section(html(), 'header');
  assert.ok(!header.includes('rounded-full'), 'header contains rounded-full');
  assert.ok(!/\bsticky\b/.test(header), 'header is sticky');
});

test('page uses the kit sidebar with the learn groups', () => {
  const src = html();
  assert.match(src, /<nav aria-label="Sidebar"/);
  for (const heading of ['Books', 'Practice', 'Study tools']) {
    assert.match(src, new RegExp(`data-oriz-sidebar-heading[^>]*>${heading}<`), heading);
  }
  assert.match(src, /href="\/learn\/"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/learn\/"/);
});

test('home link grid uses kit link cards with descriptions', () => {
  const src = html();
  const cards = src.match(/data-oriz-card-description/g) ?? [];
  assert.ok(cards.length >= 9, `expected 9 or more card descriptions, got ${cards.length}`);
});

test('footer says AGPL-3.0-or-later, links Cookies and has no MIT wording', () => {
  const src = html();
  const footer = section(src, 'footer');
  assert.ok(footer.includes('AGPL-3.0-or-later'));
  assert.match(footer, /href="\/legal\/cookies\/"[^>]*>Cookies</);
  assert.ok(!/\bMIT\b/.test(src), 'page mentions MIT');
});
