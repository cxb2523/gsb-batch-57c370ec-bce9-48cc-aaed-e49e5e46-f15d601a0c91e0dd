import assert from 'node:assert/strict';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { entries, sha256 } from './check-tarballs.mjs';
import { integrity, REGISTRY } from './npm-publish.mjs';
import { run } from './prepare.mjs';

export const tarballName = (name, version) => `${name.replace(/^@/, '').replace('/', '-')}-${version}.tgz`;

export function sh(cwd, ...args) {
  const out = run('git', args, { cwd });
  if (out.code !== 0) throw new Error(`git ${args.join(' ')}: ${out.stderr}`);
  return out.stdout.trim();
}

export function gitRepo(t, prefix, fill) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const origin = join(root, 'origin.git');
  const dir = join(root, 'work');
  sh(root, 'init', '--bare', '-b', 'main', origin);
  sh(root, 'init', '-b', 'main', dir);
  for (const [key, value] of [
    ['user.name', 'Test'],
    ['user.email', 'test@example.com'],
    ['commit.gpgsign', 'false'],
    ['tag.gpgsign', 'false'],
    ['core.autocrlf', 'false'],
  ]) {
    sh(dir, 'config', key, value);
  }
  sh(dir, 'remote', 'add', 'origin', origin);
  fill(dir);
  sh(dir, 'add', '.');
  sh(dir, 'commit', '-m', 'initial');
  sh(dir, 'push', 'origin', 'main');
  return { dir, origin };
}

export function tar(files) {
  const blocks = [];
  for (const [name, content] of Object.entries(files)) {
    const body = Buffer.from(content);
    const header = Buffer.alloc(512);
    header.write(name, 0);
    header.write('0000644\0', 100);
    header.write(`${body.length.toString(8).padStart(11, '0')}\0`, 124);
    header.write('0', 156);
    header.write('ustar\0', 257);
    blocks.push(header, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]));
}

export function github(state, now) {
  return path => {
    const url = new URL(path, 'https://api.github.com/');
    const rest = url.pathname.slice(1);
    if (rest === 'releases')
      return (state.releases ?? []).map(r => ({
        tag_name: r.tag,
        draft: r.draft,
        prerelease: r.prerelease ?? false,
        assets: r.assets.map(a => ({
          name: a.name,
          state: a.state ?? 'uploaded',
          size: a.size ?? a.bytes.length,
          digest: a.digest ?? `sha256:${sha256(a.bytes)}`,
        })),
      }));
    if (rest === 'actions/workflows/release.yml/runs') {
      const perPage = Number(url.searchParams.get('per_page') ?? 30);
      const page = Number(url.searchParams.get('page') ?? 1);
      return {
        workflow_runs: (state.releaseRuns ?? []).slice((page - 1) * perPage, page * perPage).map(run => ({
          id: run.id,
          status: run.status,
          html_url: `https://github.com/GusevP/swiftplot/actions/runs/${run.id}`,
        })),
      };
    }
    if (rest === 'environments/npm' && state.environment) {
      const { reviewers = 1, branches = ['main'] } = state.environment;
      return {
        name: 'npm',
        protection_rules: [
          ...(reviewers ? [{ type: 'required_reviewers', reviewers: [{ type: 'User' }] }] : []),
          ...(branches ? [{ type: 'branch_policy' }] : []),
        ],
        deployment_branch_policy:
          branches === 'protected'
            ? { protected_branches: true, custom_branch_policies: false }
            : branches && { protected_branches: false, custom_branch_policies: true },
      };
    }
    const branches =
      state.environment && (state.environment.branches === undefined ? ['main'] : state.environment.branches);
    if (rest === 'environments/npm/deployment-branch-policies' && Array.isArray(branches))
      return { branch_policies: branches.map(name => ({ name, type: 'branch' })) };
    const runs = typeof state.runs === 'function' ? state.runs(now()) : (state.runs ?? []);
    if (rest === 'actions/workflows/ci.yml/runs') {
      const q = url.searchParams;
      return {
        workflow_runs: runs
          .filter(
            run =>
              (!q.has('head_sha') || run.sha === q.get('head_sha')) &&
              (!q.has('branch') || run.branch === q.get('branch')) &&
              (!q.has('event') || run.event === q.get('event')),
          )
          .map(run => {
            const last = run.attempts.at(-1);
            return {
              id: run.id,
              event: run.event,
              head_branch: run.branch,
              head_sha: run.sha,
              html_url: `https://github.com/GusevP/swiftplot/actions/runs/${run.id}`,
              run_attempt: run.attempts.length,
              status: last.status,
              conclusion: last.conclusion ?? null,
            };
          }),
      };
    }
    const m = /^actions\/runs\/(\d+)\/jobs$/.exec(rest);
    const run = m && url.searchParams.get('filter') === 'latest' && runs.find(run => run.id === Number(m[1]));
    if (run)
      return {
        jobs: Object.entries(Object.assign({}, ...run.attempts.map(a => a.jobs))).map(
          ([name, conclusion]) => ({
            name,
            status: conclusion ? 'completed' : 'in_progress',
            conclusion,
          }),
        ),
      };
    return null;
  };
}

const REPO = 'GusevP/swiftplot';

// state.environment is the npm environment ({ reviewers: count, branches: names | 'protected' | null for all }),
// missing when undefined. state.remote is the bare repository standing in for GitHub's git side; state.fail(args) may return
// 'before' (the call never reached GitHub) or 'after' (GitHub applied it, the response was lost); when state.lag(args) is
// true, the next releases listing after that call shows the releases as they were before it.
export function fakeGh(state, now = () => 0) {
  const api = github(state, now);
  const ok = stdout => ({ code: 0, stdout, stderr: '' });
  const refuse = stderr => ({ code: 1, stdout: '', stderr });
  const apply = (args, cwd) => {
    if (args[0] === 'api') {
      assert.deepEqual(args.slice(1, 3), ['--hostname', 'github.com']);
      const path = args.at(-1);
      assert.ok(path.startsWith(`repos/${REPO}/`), path);
      if (args.includes('--method')) {
        assert.deepEqual(args.slice(3, 5), ['--method', 'POST']);
        const field = key => args.find(arg => arg.startsWith(`${key}=`)).slice(key.length + 1);
        if (path === `repos/${REPO}/actions/workflows/release.yml/dispatches`) {
          (state.dispatches ??= []).push({
            ref: field('ref'),
            commit: field('inputs[commit]'),
            details: field('return_run_details'),
          });
          return ok(
            state.dispatchBody ??
              JSON.stringify({ workflow_run_id: 99, html_url: `https://github.com/${REPO}/actions/runs/99` }),
          );
        }
        assert.equal(path, `repos/${REPO}/git/refs`);
        const [ref, sha] = [field('ref'), field('sha')];
        if (run('git', ['show-ref', '--verify', '--quiet', ref], { cwd: state.remote }).code === 0)
          return refuse('HTTP 422: Reference already exists');
        sh(state.remote, 'update-ref', ref, sha);
        return ok(JSON.stringify({ ref, object: { sha } }));
      }
      const body = api(path.slice(`repos/${REPO}/`.length));
      if (!body) return refuse('HTTP 404');
      const jq = args.indexOf('--jq');
      if (jq === -1) return ok(JSON.stringify(body));
      const tag = JSON.parse(/^\.\[\] \| select\(\.tag_name == (".*")\)$/.exec(args[jq + 1])[1]);
      return ok(
        body
          .filter(r => r.tag_name === tag)
          .map(r => `${JSON.stringify(r)}\n`)
          .join(''),
      );
    }
    assert.equal(args[0], 'release');
    assert.equal(args[args.indexOf('--repo') + 1], `github.com/${REPO}`);
    const [, verb, tag] = args;
    state.releases ??= [];
    const release = state.releases.find(r => r.tag === tag);
    if (verb === 'create') {
      if (args.includes('--verify-tag') && !sh(state.remote, 'tag', '--list', tag))
        return refuse(`tag ${tag} doesn't exist in the repo`);
      state.releases.push({
        tag,
        draft: args.includes('--draft'),
        prerelease: args.includes('--prerelease'),
        notes: readFileSync(args[args.indexOf('--notes-file') + 1], 'utf8'),
        assets: [],
      });
      return ok('');
    }
    if (!release) return refuse('release not found');
    if (verb === 'upload') {
      const [path] = args[3].split('#');
      const name = basename(path);
      if (release.assets.some(a => a.name === name)) return refuse(`asset ${name} already exists`);
      release.assets.push({ name, bytes: readFileSync(resolve(cwd ?? '.', path)) });
      return ok('');
    }
    if (verb === 'delete-asset') {
      const at = release.assets.findIndex(a => a.name === args[3]);
      if (at === -1) return refuse(`asset ${args[3]} not found`);
      release.assets.splice(at, 1);
      return ok('');
    }
    assert.equal(verb, 'edit');
    const rest = args.slice(5);
    const notes = rest.indexOf('--notes-file');
    if (notes !== -1) release.notes = readFileSync(rest.splice(notes, 2)[1], 'utf8');
    for (const arg of rest) {
      const m = /^--(draft|prerelease)=(true|false)$/.exec(arg);
      assert.ok(m, arg);
      release[m[1]] = m[2] === 'true';
    }
    return ok('');
  };
  return (args, { cwd } = {}) => {
    if (state.stale && args[0] === 'api' && args.at(-1).startsWith(`repos/${REPO}/releases?`)) {
      const releases = state.releases;
      state.releases = state.stale;
      state.stale = undefined;
      try {
        return apply(args, cwd);
      } finally {
        state.releases = releases;
      }
    }
    const fail = state.fail?.(args);
    if (fail === 'before') return refuse('connection reset');
    const before = state.lag?.(args) && structuredClone(state.releases ?? []);
    const out = apply(args, cwd);
    if (before) state.stale = before;
    return fail === 'after' ? refuse('connection reset') : out;
  };
}

const SLSA = 'https://slsa.dev/provenance/v1';
const attestations = spec => `${REGISTRY}-/npm/v1/attestations/${spec.replace('/', '%2f')}`;

// state.npm maps name@version to { integrity, public, provenance }; a publish is public unless
// state.staged, and, when published with --provenance, gets state.provenance ({ repository, path, commit })
// as its provenance.
// state.npmFail(args) may return 'before' (rejected) or 'after' (accepted, the response was lost).
export function fakeNpm(state) {
  state.npm ??= {};
  state.npmCalls ??= [];
  return (args, { cwd, stdio } = {}) => {
    state.npmCalls.push({ args, cwd, stdio });
    const registry = args.indexOf('--registry');
    assert.equal(args[registry + 1], REGISTRY);
    assert.ok(args.includes(`--@swiftplot:registry=${REGISTRY}`));
    const [verb, spec] = args;
    if (verb === 'view') {
      assert.ok(['dist.integrity', 'dist.attestations.url'].includes(args[2]), args[2]);
      assert.equal(args[3], '--json');
      const entry = state.npm[spec];
      if (!entry?.public || state.npmViewFail?.(args))
        return {
          code: 1,
          stdout: JSON.stringify({ error: { code: 'E404' } }),
          stderr: 'npm error code E404',
        };
      const value = args[2] === 'dist.integrity' ? entry.integrity : entry.provenance && attestations(spec);
      return { code: 0, stdout: value ? `${JSON.stringify(value)}\n` : '', stderr: '' };
    }
    assert.equal(verb, 'publish');
    assert.equal(stdio, 'inherit');
    const fail = state.npmFail?.(args);
    if (fail === 'before') return { code: 1, stdout: '', stderr: '' };
    const bytes = readFileSync(resolve(cwd, spec));
    const { name, version } = JSON.parse(entries(bytes).get('package/package.json').toString('utf8'));
    const key = `${name}@${version}`;
    if (state.npm[key]) return { code: 1, stdout: '', stderr: '' };
    state.npm[key] = {
      integrity: integrity(bytes),
      public: !state.staged,
      bytes,
      provenance: args.includes('--provenance') ? state.provenance : undefined,
    };
    return { code: fail === 'after' ? 1 : 0, stdout: '', stderr: '' };
  };
}

// A fetch for the registry's attestations endpoint, answering from fakeNpm's state.
export function fakeRegistry(state) {
  return async url => {
    const spec = Object.keys(state.npm ?? {}).find(key => attestations(key) === url);
    const entry = spec && state.npm[spec];
    if (!entry?.public || !entry.provenance) return { ok: false, status: 404, json: async () => ({}) };
    const { repository, path, commit } = entry.provenance;
    const statement = {
      subject: [
        {
          name: `pkg:npm/${spec}`,
          digest: { sha512: Buffer.from(entry.integrity.slice('sha512-'.length), 'base64').toString('hex') },
        },
      ],
      predicateType: SLSA,
      predicate: {
        buildDefinition: {
          externalParameters: { workflow: { repository, path, ref: 'refs/heads/main' } },
          resolvedDependencies: [{ uri: `git+${repository}@refs/heads/main`, digest: { gitCommit: commit } }],
        },
      },
    };
    const payload = Buffer.from(JSON.stringify(statement)).toString('base64');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        attestations: [
          { predicateType: 'https://github.com/npm/attestation/tree/main/specs/publish/v0.1' },
          { predicateType: SLSA, bundle: { dsseEnvelope: { payload } } },
        ],
      }),
    };
  };
}

export const URL_OF_REPO = 'https://github.com/GusevP/swiftplot.git';
export const NAMES = { core: 'swiftplot', react: '@swiftplot/react', vue: '@swiftplot/vue' };
function setVersion(dir, version, { isPrivate = false } = {}) {
  for (const [folder, name] of Object.entries(NAMES)) {
    const peers = name === 'swiftplot' ? {} : { peerDependencies: { swiftplot: 'workspace:^' } };
    if (isPrivate) peers.private = true;
    mkdirSync(join(dir, 'packages', folder, 'test'), { recursive: true });
    writeFileSync(
      join(dir, 'packages', folder, 'package.json'),
      `${JSON.stringify({ name, version, type: 'module', files: ['dist'], ...peers }, null, 2)}\n`,
    );
  }
}

export function workspaceRepo(t, { version = '0.1.0', changelog, isPrivate } = {}) {
  const { dir, origin } = gitRepo(t, 'swiftplot-release-test-', dir => {
    setVersion(dir, version, { isPrivate });
    for (const folder of Object.keys(NAMES))
      writeFileSync(join(dir, 'packages', folder, 'test/import.mjs'), '\n');
    for (const folder of ['react', 'vue']) writeFileSync(join(dir, 'packages', folder, 'styles.css'), '\n');
    const files = {
      'package.json': `${JSON.stringify({ name: 'workspace', private: true, repository: { url: `git+${URL_OF_REPO}` } })}\n`,
      'pnpm-lock.yaml':
        "lockfileVersion: '9.0'\n\nimporters:\n\n  packages/react:\n    devDependencies:\n      react:\n        specifier: ^19.0.0\n        version: 19.0.0\n      react-dom:\n        specifier: ^19.0.0\n        version: 19.0.0(react@19.0.0)\n\n  packages/vue:\n    devDependencies:\n      vue:\n        specifier: ^3.5.0\n        version: 3.5.0\n\npackages:\n\n  react@19.0.0:\n    resolution: {}\n\n  react-dom@19.0.0:\n    resolution: {}\n\n  vue@3.5.0:\n    resolution: {}\n",
      '.gitignore': 'dist\n.release/\npackages/core/llms-full.txt\n',
      'README.md': 'readme\n',
      LICENSE: 'MIT\n',
      'llms-full.txt': 'guide\n',
      'CHANGELOG.md':
        changelog ?? `# Changelog\n\n## Unreleased\n\n## ${version} - 2026-12-01\n\n- an entry\n`,
    };
    for (const [path, text] of Object.entries(files)) writeFileSync(join(dir, path), text);
  });
  return { dir, origin, head: () => sh(dir, 'rev-parse', 'HEAD') };
}

const walk = (dir, base = dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? walk(join(dir, entry.name), base)
      : [relative(base, join(dir, entry.name)).replaceAll('\\', '/')],
  );

export function fakePnpm(args, cwd) {
  if (args[0] === 'install') return '';
  if (args.join(' ') === '--filter ./packages/* build') {
    for (const folder of readdirSync(join(cwd, 'packages'))) {
      mkdirSync(join(cwd, 'packages', folder, 'dist'));
      writeFileSync(join(cwd, 'packages', folder, 'dist/index.js'), `export const name = '${folder}';\n`);
      writeFileSync(join(cwd, 'packages', folder, 'dist/index.d.ts'), 'export declare const name: string;\n');
    }
    writeFileSync(join(cwd, 'packages/core/dist/schema.json'), '{}\n');
    copyFileSync(join(cwd, 'llms-full.txt'), join(cwd, 'packages/core/llms-full.txt'));
    return '';
  }
  assert.equal(args[0], 'pack');
  const manifest = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'));
  const core = JSON.parse(readFileSync(join(cwd, '..', 'core', 'package.json'), 'utf8')).version;
  if (manifest.peerDependencies) manifest.peerDependencies.swiftplot = `^${core}`;
  const files = { 'package/package.json': JSON.stringify(manifest) };
  const own = ['styles.css', 'llms-full.txt'].filter(name => existsSync(join(cwd, name)));
  for (const path of ['README.md', 'LICENSE', ...own, ...walk(join(cwd, 'dist')).map(p => `dist/${p}`)])
    files[`package/${path}`] = readFileSync(join(cwd, path));
  writeFileSync(join(args[2], tarballName(manifest.name, manifest.version)), tar(files));
  return '';
}

export function fakeNpmInstall(args, cwd) {
  for (const path of args.filter(arg => arg.endsWith('.tgz'))) {
    const files = entries(readFileSync(path));
    const name = JSON.parse(files.get('package/package.json').toString('utf8')).name;
    for (const [inner, body] of files) {
      const target = join(cwd, 'node_modules', name, inner.slice('package/'.length));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, body);
    }
  }
  return '';
}

export const ciRun = (sha, over = {}) => ({
  id: 1,
  event: 'push',
  branch: 'main',
  sha,
  attempts: [{ status: 'completed', conclusion: 'success', jobs: { check: 'success', pack: 'success' } }],
  ...over,
});
