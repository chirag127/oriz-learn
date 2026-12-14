// Build the study-aids child, build the hub, then merge the child output into out/.
// Fails closed: a missing child build or a file collision stops the build.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const child = resolve(root, '../subs/oriz-learn-study-aids-learning/site');
const out = join(root, 'out');

function run(cwd, args) {
  const r = spawnSync('pnpm', args, { cwd, stdio: 'inherit', shell: true });
  if (r.status !== 0) throw new Error('pnpm ' + args.join(' ') + ' failed in ' + cwd);
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

if (!existsSync(join(child, 'package.json'))) throw new Error('study-aids child missing: ' + child);
if (!process.argv.includes('--skip-child')) run(child, ['build']);
const dist = join(child, 'dist');
if (!existsSync(join(dist, 'ncert', 'index.html'))) throw new Error('child dist incomplete: ' + dist);

run(root, ['exec', 'astro', 'build']);

// The hub owns /learn/ (index.html). Everything else comes from the child.
const hubOwned = new Set(['index.html']);
let copied = 0;
for (const file of walk(dist)) {
  const rel = relative(dist, file);
  if (hubOwned.has(rel)) continue;
  const target = join(out, rel);
  if (existsSync(target) && !readFileSync(target).equals(readFileSync(file))) {
    throw new Error('collision between hub and child: ' + rel);
  }
  mkdirSync(dirname(target), { recursive: true });
  cpSync(file, target);
  copied += 1;
}
console.log('assemble OK: merged ' + copied + ' child files into out/');
