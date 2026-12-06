import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import test from 'node:test';
import { describe, sha256, SUMS } from './check-tarballs.mjs';
import { ciPack } from './ci-pack.mjs';
import { integrity } from './npm-publish.mjs';
import { run as realRun } from './prepare.mjs';
import {
  ciRun,
  fakeGh,
  fakeNpm,
  fakeNpmInstall,
  fakePnpm,
  NAMES,
  sh,
  tarballName,
  workspaceRepo,
} from './testing.mjs';

const REPO = 'GusevP/swiftplot';
const PACKAGES = Object.values(NAMES);

function setup(t, options = {}) {
  const r = workspaceRepo(t, options);
  const version = options.version ?? '0.1.0';
  fakePnpm(['--filter', './packages/*', 'build'], r.dir);
  const state = { remote: r.origin, npm: {} };
  let outs = 0;
  const s = { ...r, version, commit: r.head(), state, runs: undefined };
  s.go = async ({ confirmed, ref = 'refs/heads/main', out } = {}) => {
    const commit = r.head();
    confirmed ??= commit;
    state.runs = s.runs ?? [ciRun(commit)];
    const gh = fakeGh(state);
    const npm = fakeNpm(state);
    const calls = [];
    const ok = stdout => ({ code: 0, stdout, stderr: '' });
    const run = (command, args, options = {}) => {
      const name = command === process.execPath ? 'node' : basename(command);
      calls.push(`${name} ${args.join(' ')}`);
      if (name === 'git') return realRun(command, args, options);
      if (name === 'gh') return gh(args, options);
      if (name === 'pnpm') return ok(fakePnpm(args, options.cwd));
      if (name === 'npm' && args[0] === 'view') return npm(args, options);
      if (name === 'npm') return ok(fakeNpmInstall(args, options.cwd));
      if (name === 'node') return ok('');
      assert.fail(`unexpected call: ${name} ${args.join(' ')}`);
    };
    out ??= join(r.dir, '..', `out-${++outs}`);
    try {
      const result = await ciPack({
        dir: r.dir,
        run,
        repo: REPO,
        commit,
        confirmed,
        ref,
        out,
        npmCommand: ['npm'],
        pnpmCommand: ['pnpm'],
      });
      return { ...result, calls, out };
    } catch (error) {
      return { error, calls, out };
    }
  };
  s.packed = calls => calls.some(line => line.startsWith('pnpm pack'));
  s.tag = (at = 'HEAD', name = `v${version}`) => sh(r.dir, 'push', 'origin', `${at}:refs/tags/${name}`);
  s.onNpm = (out, name) =>
    (state.npm[`${name}@${version}`] = {
      integrity: integrity(readFileSync(join(out, tarballName(name, version)))),
      public: true,
    });
  return s;
}

test('the guard stops before packing, naming the fix', async t => {
  const cases = [
    {
      name: 'a commit other than the confirmed one',
      go: { confirmed: 'f'.repeat(40) },
      error: /pnpm release confirmed f{40}, and this run is on [0-9a-f]{40}: .*run pnpm release again/,
    },
    {
      name: 'no confirmed commit',
      go: { confirmed: '' },
      error: /pnpm release confirmed no commit/,
    },
    {
      name: 'a ref other than main',
      go: { ref: 'refs/heads/other' },
      error: /release\.yml ran on refs\/heads\/other, not refs\/heads\/main: dispatch it on main/,
    },
    {
      name: 'version 0.0.0',
      options: { version: '0.0.0', changelog: '# Changelog\n\n## 0.0.0\n\n- x\n' },
      error: /0\.0\.0 is never released: set the version with pnpm release:prepare/,
    },
    {
      name: 'a private package',
      options: { isPrivate: true },
      error: /npm refuses private packages: .* so npm is blocked; remove "private" from them on main/,
    },
    {
      name: 'three versions that differ',
      before: s => {
        writeFileSync(
          join(s.dir, 'packages/vue/package.json'),
          JSON.stringify({ name: '@swiftplot/vue', version: '0.2.0' }),
        );
        sh(s.dir, 'commit', '-qam', 'vue');
      },
      error: /the packages disagree on the version: .*; give them one version with pnpm release:prepare/,
    },
    {
      name: 'a version not above the newest released tag',
      before: s => s.tag('HEAD', 'v0.2.0'),
      error: /v0\.2\.0 was released above 0\.1\.0.*Release a version above v0\.2\.0/,
    },
    {
      name: 'no notes',
      options: { changelog: '# Changelog\n\n## Unreleased\n\n- x\n' },
      error: /CHANGELOG\.md has no entries for 0\.1\.0; add them under "## 0\.1\.0"/,
    },
    {
      name: 'a tag at another commit',
      before: s => {
        sh(s.dir, 'commit', '-q', '--allow-empty', '-m', 'other');
        s.tag();
        sh(s.dir, 'reset', '-q', '--hard', 'HEAD~1');
      },
      error:
        /the tag v0\.1\.0 on origin is on [0-9a-f]{40}, not [0-9a-f]{40}; .*delete the tag and release again; otherwise release the next version/,
    },
  ];
  for (const c of cases)
    await t.test(c.name, async t => {
      const s = setup(t, c.options);
      c.before?.(s);
      const { error, calls } = await s.go(c.go);
      assert.match(error?.message, c.error);
      assert.equal(s.packed(calls), false);
    });
});

test('a version on npm with other bytes stops after packing, naming the fix', async t => {
  const s = setup(t);
  s.state.npm[`@swiftplot/react@${s.version}`] = { integrity: integrity(Buffer.from('other')), public: true };
  const { error, calls } = await s.go();
  assert.match(
    error.message,
    /npm has @swiftplot\/react@0\.1\.0 with another integrity .*re-run only its failed jobs; otherwise 0\.1\.0 is spent, so release the next version/,
  );
  assert.equal(s.packed(calls), true);
});

test('the version rule in every state', async t => {
  await t.test('a new version above all tags passes', async t => {
    const s = setup(t, { version: '0.2.0', changelog: '# Changelog\n\n## 0.2.0\n\n- x\n' });
    sh(s.dir, 'commit', '-q', '--allow-empty', '-m', 'older');
    s.tag('HEAD', 'v0.1.0');
    s.tag('HEAD', 'v0.1.1-rc.0');
    assert.ifError((await s.go()).error);
  });
  await t.test('a strictly newer released version stops', async t => {
    const s = setup(t);
    s.tag('HEAD', 'v0.1.1-rc.0');
    assert.match((await s.go()).error.message, /v0\.1\.1-rc\.0 was released above 0\.1\.0/);
  });
  await t.test('the same version tagged at another commit stops', async t => {
    const s = setup(t);
    sh(s.dir, 'commit', '-q', '--allow-empty', '-m', 'later');
    s.tag();
    sh(s.dir, 'reset', '-q', '--hard', 'HEAD~1');
    assert.match((await s.go()).error.message, /the tag v0\.1\.0 on origin is on/);
  });
  for (const { what, published } of [
    { what: 'nothing on npm', published: [] },
    { what: 'the core public', published: PACKAGES.slice(0, 1) },
    { what: 'everything public', published: PACKAGES },
  ])
    await t.test(`the same version tagged at this commit passes with ${what}`, async t => {
      const s = setup(t);
      s.tag();
      const first = await s.go();
      assert.ifError(first.error);
      for (const name of published) s.onNpm(first.out, name);
      const { error, version } = await s.go();
      assert.ifError(error);
      assert.equal(version, '0.1.0');
    });
});

test('a run whose ci.yml push run did not pass stops before packing', async t => {
  const failed = { status: 'completed', conclusion: 'failure', jobs: { check: 'failure', pack: null } };
  for (const [what, attempts, said] of [
    ['failed', [failed], /did not pass: it concluded failure; its check job is failure/],
    ['still running', [{ status: 'in_progress', jobs: {} }], /is in_progress; nothing was packed/],
    [
      'with a newer failed re-run of its pack job',
      [
        { status: 'completed', conclusion: 'success', jobs: { check: 'success', pack: 'success' } },
        { status: 'completed', conclusion: 'failure', jobs: { pack: 'failure' } },
      ],
      /attempt 2\) did not pass: it concluded failure; its pack job is failure/,
    ],
    [
      'without a passed check job',
      [{ status: 'completed', conclusion: 'success', jobs: { pack: 'success' } }],
      /its check job is missing/,
    ],
    [
      'without a passed pack job',
      [{ status: 'completed', conclusion: 'success', jobs: { check: 'success', pack: 'cancelled' } }],
      /its pack job is cancelled/,
    ],
  ])
    await t.test(what, async t => {
      const s = setup(t);
      s.runs = [ciRun(s.commit, { attempts })];
      const { error, calls } = await s.go();
      assert.match(error.message, said);
      assert.match(error.message, /Dispatch again once that run has passed, or fix main/);
      assert.equal(s.packed(calls), false);
    });
  await t.test('missing', async t => {
    const s = setup(t);
    s.runs = [];
    const { error, calls } = await s.go();
    assert.match(error.message, /there is no ci\.yml push run on main for [0-9a-f]{40}; nothing was packed/);
    assert.equal(s.packed(calls), false);
  });
});

test('a GitHub API failure while reading the ci.yml runs passes through unchanged', async t => {
  const s = setup(t);
  s.runs = () => {
    throw new Error('HTTP 403: Resource not accessible by integration');
  };
  const { error, calls } = await s.go();
  assert.equal(error.message, 'HTTP 403: Resource not accessible by integration');
  assert.equal(s.packed(calls), false);
});

test('the summary lists the files, the commit, the version and the notes; the digest is that of SHA256SUMS', async t => {
  const s = setup(t);
  const { error, summary, digest, out } = await s.go();
  assert.ifError(error);
  assert.equal(digest, sha256(readFileSync(join(out, SUMS))));
  assert.deepEqual(summary, [
    `Release v0.1.0 of ${REPO}`,
    `  commit:      ${s.commit}`,
    '  pre-release: no',
    '  files:',
    ...describe(out).map(f => `    ${f.name}  ${f.size} bytes  sha256 ${f.sha256}`),
    '  notes:',
    '    - an entry',
  ]);
  assert.deepEqual(
    describe(out).map(f => f.name),
    [SUMS, ...PACKAGES.map(name => tarballName(name, '0.1.0'))].sort(),
  );
});
