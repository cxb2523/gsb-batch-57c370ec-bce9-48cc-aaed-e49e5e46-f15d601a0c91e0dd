import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import test from 'node:test';
import { run as realRun } from './prepare.mjs';
import { checks, release } from './release.mjs';
import { ciRun, fakeGh, github, sh, URL_OF_REPO, workspaceRepo as repo } from './testing.mjs';

function commit(r, message, { push = true } = {}) {
  writeFileSync(join(r.dir, 'README.md'), `${message}\n`);
  sh(r.dir, 'commit', '-am', message);
  if (push) sh(r.dir, 'push', 'origin', 'HEAD:main');
  return r.head();
}

const clock = () => {
  let t = 0;
  return { now: () => t, sleep: async ms => void (t += ms) };
};

function harness(r, state = {}) {
  const { now, sleep } = clock();
  const calls = [];
  const printed = [];
  const asked = [];
  state.remote = r.origin;
  if (!('environment' in state)) state.environment = {};
  const gh = fakeGh(state, now);
  const run = (command, args, options = {}) => {
    const name = basename(command);
    calls.push(`${name} ${args.join(' ')}`);
    if (name === 'git' && args[0] === 'remote' && args[1] === 'get-url')
      return {
        code: 0,
        stdout: `${(args[2] === '--push' && state.pushUrls) || state.origin || URL_OF_REPO}\n`,
        stderr: '',
      };
    if (name === 'git') return realRun(command, args, options);
    if (name === 'gh') return gh(args, options);
    assert.fail(`unexpected call: ${name} ${args.join(' ')}`);
  };
  return {
    calls,
    printed,
    asked,
    now,
    dispatched: () => state.dispatches ?? [],
    release: ({ dryRun = false, answer, onAsk } = {}) =>
      release({
        dir: r.dir,
        run,
        dryRun,
        ask: async question => {
          asked.push(question);
          onAsk?.();
          return answer === undefined ? question.split(' ')[1] : answer;
        },
        print: line => printed.push(line),
        sleep,
        now,
      }),
  };
}

test('on confirmation it dispatches release.yml on main with the commit and prints the run', async t => {
  const r = repo(t, { version: '0.1.0-rc.0' });
  const head = r.head();
  const h = harness(r, { runs: [ciRun(head)], releaseRuns: [{ id: 7, status: 'completed' }] });
  const result = await h.release();
  assert.deepEqual(h.dispatched(), [{ ref: 'main', commit: head, details: 'true' }]);
  assert.equal(result.url, 'https://github.com/GusevP/swiftplot/actions/runs/99');
  assert.equal(h.asked.length, 1);
  const out = h.printed.join('\n');
  assert.match(out, /Release v0\.1\.0-rc\.0 of GusevP\/swiftplot/);
  assert.match(out, new RegExp(`commit: +${head}`));
  assert.match(out, /pre-release: yes/);
  assert.match(out, /- an entry/);
  assert.ok(out.includes(`Dispatched release.yml on main for ${head}: ${result.url}`));
  assert.match(out, /approve the npm environment after checking the files/);
});

test('a tag already at this commit is dispatched again, as after a run that stopped', async t => {
  const r = repo(t);
  sh(r.dir, 'push', 'origin', 'HEAD:refs/tags/v0.1.0');
  const h = harness(r, { runs: [ciRun(r.head())] });
  await h.release();
  assert.equal(h.dispatched().length, 1);
});

test('a dispatch GitHub answers with no body points at the workflow runs', async t => {
  const r = repo(t);
  const h = harness(r, { runs: [ciRun(r.head())], dispatchBody: '' });
  const result = await h.release();
  assert.equal(result.url, 'https://github.com/GusevP/swiftplot/actions/workflows/release.yml');
});

test('it stops, naming the reason, before asking or dispatching', async t => {
  const cases = [
    { name: 'at 0.0.0', version: '0.0.0', error: /0\.0\.0 is never released/ },
    {
      name: 'private packages',
      isPrivate: true,
      error: /npm refuses private packages: swiftplot, @swiftplot\/react, @swiftplot\/vue are "private"/,
    },
    {
      name: 'packages on different versions',
      setup: r => {
        writeFileSync(
          join(r.dir, 'packages/vue/package.json'),
          JSON.stringify({ name: '@swiftplot/vue', version: '0.2.0' }),
        );
        commit(r, 'split');
      },
      error:
        /the packages disagree on the version: .*; give them one version with pnpm release:prepare on main/,
    },
    {
      name: 'a dirty tree',
      setup: r => writeFileSync(join(r.dir, 'new.txt'), 'x\n'),
      error: /the working tree is not clean/,
    },
    {
      name: 'HEAD is not origin/main',
      setup: r => commit(r, 'local only', { push: false }),
      error: /is not origin\/main/,
    },
    {
      name: 'a version not higher than the highest tag',
      setup: r => sh(r.dir, 'push', 'origin', 'HEAD:refs/tags/v0.2.0'),
      error: /v0\.2\.0 was released above 0\.1\.0.*Release a version above v0\.2\.0/,
    },
    {
      name: 'the tag at another commit',
      setup: r => {
        sh(r.dir, 'push', 'origin', 'HEAD:refs/tags/v0.1.0');
        commit(r, 'later');
      },
      error: /the tag v0\.1\.0 on origin is on [0-9a-f]{40}, not [0-9a-f]{40}/,
    },
    {
      name: 'no changelog entries for the version',
      changelog: '# Changelog\n\n## Unreleased\n\n- not yet\n',
      error: /CHANGELOG\.md has no entries for 0\.1\.0/,
    },
    {
      name: 'no passing ci.yml push run',
      runs: [],
      error:
        /there is no ci\.yml push run on main for [0-9a-f]{40} after 5 minutes: no successful workflow run/,
    },
    {
      name: 'a release run waiting for approval',
      releaseRuns: [
        { id: 8, status: 'completed' },
        { id: 9, status: 'waiting' },
      ],
      error:
        /the release run https:\/\/github\.com\/GusevP\/swiftplot\/actions\/runs\/9 is waiting: approve or reject its npm environment, or cancel it/,
    },
    {
      name: 'a release run behind a full page of completed runs',
      releaseRuns: [
        ...Array.from({ length: 100 }, (_, i) => ({ id: 200 - i, status: 'completed' })),
        { id: 50, status: 'in_progress' },
      ],
      error: /the release run https:\/\/github\.com\/GusevP\/swiftplot\/actions\/runs\/50 is in_progress/,
    },
    { name: 'no npm environment', environment: undefined, error: /the npm environment does not exist/ },
    {
      name: 'an npm environment with no required reviewer',
      environment: { reviewers: 0 },
      error: /the npm environment has no required reviewer, so publish would run unapproved; set it up/,
    },
    {
      name: 'an npm environment open to every branch',
      environment: { branches: null },
      error: /the npm environment does not allow main only as its deployment branch/,
    },
    {
      name: 'an npm environment open to protected branches',
      environment: { branches: 'protected' },
      error: /does not allow main only/,
    },
    {
      name: 'an npm environment open to main and another branch',
      environment: { branches: ['main', 'release/*'] },
      error: /does not allow main only/,
    },
    {
      name: 'origin is another repository',
      origin: 'git@github.com:someone/swiftplot.git',
      error: /origin is github\.com\/someone\/swiftplot, not github\.com\/GusevP\/swiftplot/,
    },
    {
      name: 'origin is another repository, behind a token',
      origin: 'https://x-access-token:s3cret@github.com/someone/swiftplot.git',
      error: e =>
        !e.message.includes('s3cret') &&
        /origin is github\.com\/someone\/swiftplot, not github\.com\/GusevP\/swiftplot/.test(e.message),
    },
    {
      name: 'origin carries a token in its query',
      origin: 'https://github.com/GusevP/swiftplot.git?access_token=s3cret',
      error: e =>
        !e.message.includes('s3cret') &&
        /origin is a URL that names no GitHub repository, not github\.com\/GusevP\/swiftplot/.test(e.message),
    },
    {
      name: 'origin pushes to another repository',
      pushUrls: `${URL_OF_REPO}\nhttps://user:s3cret@github.com/someone/swiftplot.git\n`,
      error: e =>
        !e.message.includes('s3cret') &&
        /origin pushes to github\.com\/someone\/swiftplot, not github\.com\/GusevP\/swiftplot/.test(
          e.message,
        ),
    },
  ];
  for (const c of cases) {
    await t.test(c.name, async t => {
      const r = repo(t, c);
      c.setup?.(r);
      const h = harness(r, {
        origin: c.origin,
        pushUrls: c.pushUrls,
        runs: c.runs ?? [ciRun(r.head())],
        releaseRuns: c.releaseRuns,
        ...('environment' in c ? { environment: c.environment } : {}),
      });
      await assert.rejects(h.release(), c.error);
      assert.deepEqual(h.dispatched(), []);
      assert.deepEqual(h.asked, []);
    });
  }
});

test('a release run that starts while the prompt is open stops the dispatch', async t => {
  const r = repo(t);
  const state = { runs: [ciRun(r.head())], releaseRuns: [] };
  const h = harness(r, state);
  await assert.rejects(
    h.release({ onAsk: () => state.releaseRuns.push({ id: 12, status: 'queued' }) }),
    /the release run \S+\/runs\/12 is queued: .*; nothing was dispatched/,
  );
  assert.equal(h.asked.length, 1);
  assert.deepEqual(h.dispatched(), []);
});

test('anything but the exact version stops without dispatching', async t => {
  const r = repo(t, { version: '0.1.0-rc.0' });
  for (const answer of ['no', '0.1.0', '0.1.0-rc.0 ', '', null]) {
    const h = harness(r, { runs: [ciRun(r.head())] });
    await assert.rejects(h.release({ answer }), /not confirmed; nothing was dispatched/);
    assert.equal(h.asked.length, 1);
    assert.deepEqual(h.dispatched(), []);
  }
});

test('--dry-run shows everything, lists every reason, and dispatches nothing', async t => {
  const r = repo(t, { version: '0.0.0' });
  sh(r.dir, 'switch', '-c', 'feature');
  commit(r, 'on a branch', { push: false });
  const h = harness(r, { runs: [], releaseRuns: [{ id: 9, status: 'in_progress' }], environment: undefined });
  const result = await h.release({ dryRun: true });
  assert.deepEqual(h.dispatched(), []);
  assert.deepEqual(h.asked, []);
  assert.equal(h.now(), 0);
  const out = h.printed.join('\n');
  assert.match(out, /Release v0\.0\.0 of GusevP\/swiftplot/);
  assert.match(out, /Dry run: nothing was dispatched/);
  assert.match(out, /- 0\.0\.0 is never released/);
  assert.match(out, /- HEAD [0-9a-f]+ is not origin\/main .*the commit is not on main/);
  assert.match(out, /- there is no ci\.yml push run on main for [0-9a-f]+: no successful workflow run/);
  assert.match(out, /- the release run \S+\/runs\/9 is in_progress/);
  assert.match(out, /- the npm environment does not exist/);
  assert.equal(result.reasons.length, 5);
});

test('a GitHub API failure stops even a dry run, and is not called a missing workflow run', async t => {
  const r = repo(t);
  const h = harness(r, { runs: [ciRun(r.head())], fail: args => (args[0] === 'api' ? 'before' : undefined) });
  const error = await h.release({ dryRun: true }).catch(error => error);
  assert.match(error.message, /connection reset/);
  assert.doesNotMatch(error.message, /no successful workflow run/);
  assert.deepEqual(h.dispatched(), []);
});

test('checks: only a passing push run on main counts', async t => {
  const SHA = 'a'.repeat(40);
  const attempt = (status, conclusion, jobs) => ({ status, conclusion, jobs });
  const cases = [
    { name: 'a successful push run whose check and pack jobs succeeded', runs: [ciRun(SHA)], waited: 0 },
    {
      name: 'check green while pack has not appeared waits',
      runs: t =>
        t < 60_000
          ? [ciRun(SHA, { attempts: [attempt('in_progress', null, { check: 'success' })] })]
          : [ciRun(SHA)],
      waited: 60_000,
    },
    {
      name: 'a successful pull-request or dispatch run on the same commit does not count',
      runs: [
        ciRun(SHA, { id: 1, event: 'pull_request', branch: 'feature' }),
        ciRun(SHA, { id: 2, event: 'workflow_dispatch' }),
      ],
      error: /there is no ci\.yml push run on main for a+ after 5 minutes/,
      waited: 300_000,
    },
    {
      name: 'a stale successful attempt followed by a failed re-run',
      runs: [
        ciRun(SHA, {
          attempts: [
            attempt('completed', 'success', { check: 'success', pack: 'success' }),
            attempt('completed', 'failure', { check: 'failure', pack: 'skipped' }),
          ],
        }),
      ],
      error:
        /attempt 2\) did not pass: it concluded failure; its check job is failure; its pack job is skipped/,
      waited: 0,
    },
    {
      name: 'a run recovered by re-running only its failed pack job',
      runs: [
        ciRun(SHA, {
          attempts: [
            attempt('completed', 'failure', { check: 'success', pack: 'failure' }),
            attempt('completed', 'success', { pack: 'success' }),
          ],
        }),
      ],
      waited: 0,
    },
    {
      name: 'a skipped job',
      runs: [
        ciRun(SHA, { attempts: [attempt('completed', 'success', { check: 'success', pack: 'skipped' })] }),
      ],
      error: /its pack job is skipped/,
      waited: 0,
    },
    {
      name: 'a cancelled job',
      runs: [ciRun(SHA, { attempts: [attempt('completed', 'cancelled', { check: 'cancelled' })] })],
      error: /it concluded cancelled; its check job is cancelled; its pack job is missing/,
      waited: 0,
    },
    {
      name: 'no run after the grace period',
      runs: [],
      error: /no ci\.yml push run .* after 5 minutes/,
      waited: 300_000,
    },
    {
      name: 'a run still going after 30 minutes',
      runs: [ciRun(SHA, { attempts: [attempt('in_progress', null, {})] })],
      error: /is in_progress after 30 minutes/,
      waited: 1_800_000,
    },
  ];
  for (const c of cases) {
    await t.test(c.name, async () => {
      const { now, sleep } = clock();
      const api = github({ runs: c.runs }, now);
      const done = checks({ api, commit: SHA, sleep, now });
      if (c.error) await assert.rejects(done, c.error);
      else assert.equal((await done).head_sha, SHA);
      assert.equal(now(), c.waited);
    });
  }
});
