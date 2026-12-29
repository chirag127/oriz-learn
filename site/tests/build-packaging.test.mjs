import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const buildScript = fileURLToPath(new URL('../scripts/build.mjs', import.meta.url));
const allowed = new Set(['SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATH', 'PATHEXT', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']);
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => allowed.has(key.toUpperCase())));

// A local CLI fixture produces controlled Astro-shaped build output, without a
// package manager, dependency installation, or a real site build.
const fakeAstro = `
import fs from 'node:fs';
import path from 'node:path';
const cwd = process.cwd();
const args = process.argv.slice(2);
fs.writeFileSync(path.join(cwd, 'invocation.json'), JSON.stringify({ args, secret: 'PACKAGING_TEST_SECRET' in process.env, nodeOptions: 'NODE_OPTIONS' in process.env, ci: process.env.CI, telemetry: process.env.ASTRO_TELEMETRY_DISABLED }));
const index = args.indexOf('--outDir');
const out = index === -1 ? path.join(cwd, 'dist') : path.resolve(cwd, args[index + 1]);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const [name, content] of Object.entries(JSON.parse(fs.readFileSync(path.join(cwd, 'generated.json'), 'utf8')))) {
  const file = path.join(out, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
const linkTarget = path.join(cwd, 'link-target');
if (fs.existsSync(linkTarget)) fs.symlinkSync(fs.readFileSync(linkTarget, 'utf8'), path.join(out, 'linked'), 'junction');
if (fs.existsSync(path.join(cwd, 'fail-build'))) process.exit(17);
`;

function put(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-package-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const site = path.join(root, 'site');
  const child = path.join(root, 'subs', 'oriz-learn-study-aids-learning', 'site');
  const out = path.join(site, 'out');
  const dist = path.join(child, 'dist');
  put(path.join(site, 'scripts', 'build.mjs'), fs.readFileSync(buildScript));
  for (const project of [site, child]) {
    put(path.join(project, 'package.json'), '{}');
    put(path.join(project, 'astro.config.mjs'), '');
    put(path.join(project, 'node_modules', 'astro', 'bin', 'astro.mjs'), fakeAstro);
  }
  put(path.join(site, 'generated.json'), JSON.stringify({ 'index.html': 'hub home', '_astro/shared.js': 'shared', 'collision.txt': 'same' }));
  put(path.join(child, 'generated.json'), JSON.stringify({ 'index.html': 'child home', 'ncert/index.html': 'child ncert', '_astro/shared.js': 'shared', 'collision.txt': 'same' }));
  put(path.join(dist, 'index.html'), 'prebuilt child home');
  put(path.join(dist, 'ncert', 'index.html'), 'prebuilt ncert');
  put(path.join(out, 'index.html'), 'old home');
  put(path.join(out, 'keep', 'nested.txt'), 'old asset');
  return { root, site, child, out, dist };
}

function run(site, ...args) {
  // Inject variables only after starting the launcher; the build's children
  // must not inherit them. The launcher itself receives an OS-only allowlist.
  const launcher = `process.env.PACKAGING_TEST_SECRET = 'do-not-inherit'; process.env.NODE_OPTIONS = '--no-warnings'; process.argv.push(...JSON.parse(process.argv[2])); await import((await import('node:url')).pathToFileURL(process.argv[1]).href);`;
  return spawnSync(process.execPath, ['--input-type=module', '-e', launcher, path.join(site, 'scripts', 'build.mjs'), JSON.stringify(args)], { cwd: site, env, encoding: 'utf8', shell: false });
}

function runWithRenameFailure(site, failRollback) {
  // Patch only the launcher process; the build's Astro subprocesses remain untouched.
  const launcher = `
    import fs from 'node:fs';
    import path from 'node:path';
    import { pathToFileURL } from 'node:url';
    const rename = fs.renameSync;
    const out = path.join(process.cwd(), 'out');
    fs.renameSync = (source, destination) => {
      if (destination === out && (path.basename(source) === 'next' || ${failRollback})) {
        throw new Error('injected rename failure');
      }
      return rename(source, destination);
    };
    await import(pathToFileURL(process.argv[1]).href);
  `;
  return spawnSync(process.execPath, ['--input-type=module', '-e', launcher, path.join(site, 'scripts', 'build.mjs')], { cwd: site, env, encoding: 'utf8', shell: false });
}

function snapshot(dir) {
  const result = {};
  function visit(base, relative = '') {
    for (const entry of fs.readdirSync(path.join(base, relative), { withFileTypes: true })) {
      const name = path.join(relative, entry.name);
      if (entry.isDirectory()) visit(base, name);
      else result[name] = fs.readFileSync(path.join(base, name), 'utf8');
    }
  }
  visit(dir);
  return result;
}

function expectPreserved(f, result, message) {
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, message);
  assert.deepEqual(snapshot(f.out), { 'index.html': 'old home', [path.join('keep', 'nested.txt')]: 'old asset' });
}

test('builds both projects with installed CLIs and publishes a complete merge', (t) => {
  const f = fixture(t);
  const result = run(f.site);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(snapshot(f.out), {
    'index.html': 'hub home',
    [path.join('_astro', 'shared.js')]: 'shared',
    'collision.txt': 'same',
    [path.join('ncert', 'index.html')]: 'child ncert',
  });
  for (const project of [f.site, f.child]) {
    const call = JSON.parse(fs.readFileSync(path.join(project, 'invocation.json'), 'utf8'));
    assert.equal(call.args[0], 'build');
    assert.equal(call.secret, false);
    assert.equal(call.nodeOptions, false);
    assert.equal(call.ci, 'true');
    assert.equal(call.telemetry, '1');
  }
  const hubCall = JSON.parse(fs.readFileSync(path.join(f.site, 'invocation.json'), 'utf8'));
  assert.ok(hubCall.args.includes('--outDir'));
});

test('--skip-child uses existing dist and does not require or invoke its CLI', (t) => {
  const f = fixture(t);
  fs.rmSync(path.join(f.child, 'node_modules'), { recursive: true });
  const result = run(f.site, '--skip-child');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(path.join(f.out, 'index.html'), 'utf8'), 'hub home');
  assert.equal(fs.readFileSync(path.join(f.out, 'ncert', 'index.html'), 'utf8'), 'prebuilt ncert');
  assert.equal(fs.existsSync(path.join(f.child, 'invocation.json')), false);
});

for (const [name, arrange, pattern] of [
  ['missing child manifest', (f) => fs.rmSync(path.join(f.child, 'package.json')), /ENOENT/],
  ['missing hub CLI', (f) => fs.rmSync(path.join(f.site, 'node_modules', 'astro'), { recursive: true }), /Missing installed Astro CLI/],
  ['missing child CLI', (f) => fs.rmSync(path.join(f.child, 'node_modules', 'astro'), { recursive: true }), /Missing installed Astro CLI/],
  ['child build failure', (f) => put(path.join(f.child, 'fail-build'), ''), /Command failed/],
  ['incomplete child build', (f) => put(path.join(f.child, 'generated.json'), JSON.stringify({ 'index.html': 'no ncert' })), /Missing prerequisite directory/],
  ['hub build failure', (f) => put(path.join(f.site, 'fail-build'), ''), /Command failed/],
  ['different shared asset', (f) => put(path.join(f.child, 'generated.json'), JSON.stringify({ 'ncert/index.html': 'ncert', 'collision.txt': 'different' })), /Collision between hub and child/],
  ['file obstructs a child directory', (f) => put(path.join(f.site, 'generated.json'), JSON.stringify({ 'index.html': 'hub', 'ncert': 'not a directory' })), /EEXIST|ENOTDIR/],
]) {
  test(`${name} preserves the previous assembly`, (t) => {
    const f = fixture(t);
    arrange(f);
    expectPreserved(f, run(f.site), pattern);
  });
}

test('missing prebuilt ncert page fails before the hub build and preserves output', (t) => {
  const f = fixture(t);
  fs.rmSync(path.join(f.dist, 'ncert'), { recursive: true });
  expectPreserved(f, run(f.site, '--skip-child'), /Missing prerequisite directory|ENOENT/);
  assert.equal(fs.existsSync(path.join(f.site, 'invocation.json')), false);
});

test('failed publication restores the previous assembly', (t) => {
  const f = fixture(t);
  expectPreserved(f, runWithRenameFailure(f.site, false), /injected rename failure/);
  assert.deepEqual(fs.readdirSync(f.site).filter((name) => name.startsWith('.out-')), []);
});

test('failed rollback retains the previous assembly in the transaction', (t) => {
  const f = fixture(t);
  const result = runWithRenameFailure(f.site, true);
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /injected rename failure/);
  assert.equal(fs.existsSync(f.out), false);
  const transactions = fs.readdirSync(f.site).filter((name) => name.startsWith('.out-'));
  assert.equal(transactions.length, 1);
  assert.deepEqual(snapshot(path.join(f.site, transactions[0], 'previous')), {
    'index.html': 'old home',
    [path.join('keep', 'nested.txt')]: 'old asset',
  });
});

function makeLink(t, target, link, type) {
  try { fs.symlinkSync(target, link, type); } catch (error) {
    if (['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) {
      t.skip(`Creating ${type} links is not supported: ${error.code}`);
      return false;
    }
    throw error;
  }
  return true;
}

test('rejects a linked child tree before building and preserves output', (t) => {
  const f = fixture(t);
  const external = path.join(f.root, 'external');
  put(path.join(external, 'index.html'), 'outside');
  if (!makeLink(t, external, path.join(f.dist, 'linked'), 'junction')) return;
  expectPreserved(f, run(f.site, '--skip-child'), /Symlink in packaging tree/);
  assert.equal(fs.existsSync(path.join(f.site, 'invocation.json')), false);
  assert.equal(fs.readFileSync(path.join(external, 'index.html'), 'utf8'), 'outside');
});

test('rejects a linked output destination without touching external or previous files', (t) => {
  const f = fixture(t);
  const external = path.join(f.root, 'external');
  const previous = path.join(f.site, 'previous-output');
  put(path.join(external, 'sentinel'), 'outside');
  fs.renameSync(f.out, previous);
  if (!makeLink(t, external, f.out, 'junction')) return;
  const result = run(f.site);
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /Symlink in packaging path/);
  assert.ok(fs.lstatSync(f.out).isSymbolicLink());
  assert.deepEqual(snapshot(external), { sentinel: 'outside' });
  assert.deepEqual(snapshot(previous), { 'index.html': 'old home', [path.join('keep', 'nested.txt')]: 'old asset' });
  assert.equal(fs.existsSync(path.join(f.child, 'invocation.json')), false);
});

test('rejects a link created by the staged hub build and preserves output', (t) => {
  const f = fixture(t);
  const external = path.join(f.root, 'external');
  const probe = path.join(f.site, 'link-probe');
  put(path.join(external, 'sentinel'), 'outside');
  if (!makeLink(t, external, probe, 'junction')) return;
  fs.unlinkSync(probe);
  put(path.join(f.site, 'link-target'), external);
  expectPreserved(f, run(f.site), /Symlink in packaging tree/);
  assert.deepEqual(snapshot(external), { sentinel: 'outside' });
});

test('accepts project-local pnpm-style Astro junctions', (t) => {
  const f = fixture(t);
  for (const project of [f.site, f.child]) {
    const modules = path.join(project, 'node_modules');
    const astro = path.join(modules, 'astro');
    const target = path.join(modules, '.pnpm', 'astro', 'node_modules', 'astro');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(astro, target);
    if (!makeLink(t, target, astro, 'junction')) return;
  }
  const result = run(f.site);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(fs.readFileSync(path.join(f.out, 'index.html'), 'utf8'), 'hub home');
  assert.equal(fs.readFileSync(path.join(f.out, 'ncert', 'index.html'), 'utf8'), 'child ncert');
});

test('rejects an escaping Astro CLI and preserves output', (t) => {
  const f = fixture(t);
  const external = path.join(f.root, 'external-astro');
  put(path.join(external, 'bin', 'astro.mjs'), fakeAstro);
  const astro = path.join(f.site, 'node_modules', 'astro');
  fs.rmSync(astro, { recursive: true });
  if (!makeLink(t, external, astro, 'junction')) return;
  expectPreserved(f, run(f.site), /Astro CLI escapes node_modules/);
});
