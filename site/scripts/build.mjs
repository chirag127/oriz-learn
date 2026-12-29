// Build the study-aids child and hub, then publish their merged output together.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.dirname(site);
const child = path.join(root, 'subs', 'oriz-learn-study-aids-learning', 'site');
const dist = path.join(child, 'dist');
const out = path.join(site, 'out');

function inside(rootPath, candidate) {
  const relative = path.relative(rootPath, candidate);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

// Reject links, including dangling ones, in build and packaging paths.
function safeDirectory(directory) {
  if (!inside(root, directory)) throw new Error(`Path escapes Learn root: ${directory}`);
  const parts = path.relative(root, directory).split(path.sep).filter(Boolean);
  const canonicalRoot = fs.realpathSync(root);
  let current = root;
  for (let index = 0; index <= parts.length; index++) {
    let stat;
    try { stat = fs.lstatSync(current); } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
    if (stat.isSymbolicLink()) throw new Error(`Symlink in packaging path: ${current}`);
    if (!stat.isDirectory()) throw new Error(`Expected a directory: ${current}`);
    if (!inside(canonicalRoot, fs.realpathSync(current))) throw new Error(`Path escapes Learn root: ${current}`);
    if (index < parts.length) current = path.join(current, parts[index]);
  }
  return true;
}

function requireDirectory(directory) {
  if (!safeDirectory(directory)) throw new Error(`Missing prerequisite directory: ${directory}`);
}

function requireFile(file) {
  requireDirectory(path.dirname(file));
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink()) throw new Error(`Symlink in packaging source: ${file}`);
  if (!stat.isFile()) throw new Error(`Expected a file: ${file}`);
}

function filesIn(directory, relative = '') {
  const files = [];
  for (const entry of fs.readdirSync(path.join(directory, relative), { withFileTypes: true })) {
    const file = path.join(relative, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symlink in packaging tree: ${path.join(directory, file)}`);
    if (entry.isDirectory()) files.push(...filesIn(directory, file));
    else if (entry.isFile()) files.push(file);
    else throw new Error(`Unsupported packaging asset: ${path.join(directory, file)}`);
  }
  return files;
}

function astroCli(project) {
  const modules = path.join(project, 'node_modules');
  requireDirectory(modules);
  const cli = path.join(modules, 'astro', 'bin', 'astro.mjs');
  // pnpm links packages inside node_modules; never accept an escaping CLI.
  const stat = fs.statSync(cli, { throwIfNoEntry: false });
  if (!stat?.isFile()) throw new Error(`Missing installed Astro CLI: ${cli}; dependencies must already be installed`);
  if (!inside(fs.realpathSync(modules), fs.realpathSync(cli))) throw new Error(`Astro CLI escapes node_modules: ${cli}`);
  return cli;
}

function buildEnvironment() {
  const allowed = new Set(['SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATH', 'PATHEXT', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']);
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (allowed.has(key.toUpperCase()) && value !== undefined) env[key] = value;
  }
  env.CI = 'true';
  env.ASTRO_TELEMETRY_DISABLED = '1';
  return env;
}

const skipChild = process.argv.includes('--skip-child');
requireDirectory(site);
requireDirectory(child);
for (const file of [path.join(site, 'package.json'), path.join(site, 'astro.config.mjs'), path.join(child, 'package.json')]) requireFile(file);
const hubCli = astroCli(site);
let childCli;
if (!skipChild) {
  requireFile(path.join(child, 'astro.config.mjs'));
  childCli = astroCli(child);
}
const hadOut = safeDirectory(out);
if (hadOut) filesIn(out);
const hadDist = safeDirectory(dist);
if (hadDist) filesIn(dist);
if (skipChild) requireFile(path.join(dist, 'ncert', 'index.html'));

const env = buildEnvironment();
const run = (cwd, cli, args) => execFileSync(process.execPath, [cli, 'build', ...args], { cwd, env, stdio: 'inherit', shell: false });
const transaction = fs.mkdtempSync(path.join(site, '.out-'));
const next = path.join(transaction, 'next');
const previous = path.join(transaction, 'previous');
let backedUp = false;
let installed = false;
try {
  if (!skipChild) run(child, childCli, []);
  requireDirectory(dist);
  requireFile(path.join(dist, 'ncert', 'index.html'));
  const childFiles = filesIn(dist);

  // Astro must not write directly to the currently published assembly.
  run(site, hubCli, ['--outDir', next]);
  requireDirectory(next);
  requireFile(path.join(next, 'index.html'));
  filesIn(next);

  let copied = 0;
  for (const file of childFiles) {
    if (file === 'index.html') continue; // The hub owns /learn/.
    const source = path.join(dist, file);
    const target = path.join(next, file);
    requireFile(source);
    if (fs.existsSync(target)) {
      const stat = fs.lstatSync(target);
      if (!stat.isFile() || !fs.readFileSync(target).equals(fs.readFileSync(source))) {
        throw new Error(`Collision between hub and child: ${file}`);
      }
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(source, target, { force: false, errorOnExist: true });
    copied++;
  }

  if (safeDirectory(out) !== hadOut) throw new Error('Learn output changed during packaging');
  if (hadOut) {
    filesIn(out);
    fs.renameSync(out, previous);
    backedUp = true;
  }
  fs.renameSync(next, out);
  installed = true;
  console.log(`assemble OK: merged ${copied} child files into out/`);
} catch (error) {
  if (backedUp && !installed) {
    fs.renameSync(previous, out);
    backedUp = false;
  }
  throw error;
} finally {
  // If restoration fails, retain the backup rather than deleting the old output.
  if (!backedUp || installed) fs.rmSync(transaction, { recursive: true, force: true });
}
