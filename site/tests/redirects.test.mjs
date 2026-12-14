import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const rules = readFileSync(new URL('../public/_redirects', import.meta.url), 'utf8')
  .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));

function resolveRule(path) {
  for (const [from, to, status] of rules) {
    if (from.endsWith('/*')) {
      const prefix = from.slice(0, -1);
      if (path.startsWith(prefix)) return { to: to.replace(':splat', path.slice(prefix.length)), status };
    } else if (from === path) return { to, status };
  }
  return null;
}

test('every rule is a 301 into /learn/', () => {
  assert.ok(rules.length > 0 && rules.length < 2000);
  for (const [, to, status] of rules) {
    assert.equal(status, '301');
    assert.ok(to.startsWith('/learn/'), to);
  }
});

for (const [from, to] of [
  ['/learn/study-aids/ncert/class-10/', '/learn/ncert/class-10/'],
  ['/learn/study-aids/learning/mock-tests/', '/learn/mock-tests/'],
  ['/learn/study-aids', '/learn/'],
  ['/apps/learning/flashcards/', '/learn/flashcards/'],
  ['/apps/learning', '/learn/'],
]) {
  test(`${from} -> ${to}`, () => assert.equal(resolveRule(from)?.to, to));
}
