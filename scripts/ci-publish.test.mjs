import assert from 'node:assert/strict';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { sha256, SUMS, writeSums } from './check-tarballs.mjs';
import { publish } from './ci-publish.mjs';
import { integrity, REGISTRY } from './npm-publish.mjs';
import { run as realRun } from './prepare.mjs';
import { fakeGh, fakeNpm, fakeRegistry, gitRepo, sh, tar, tarballName } from './testing.mjs';

const REPO = 'GusevP/swiftplot';
const WORKFLOW = '.github/workflows/release.yml';
const NAMES = ['swiftplot', '@swiftplot/react', '@swiftplot/vue'];

function setup(t, version = '0.1.0') {
  const { dir, origin } = gitRepo(t, 'swiftplot-ci-publish-test-', dir =>
    writeFileSync(
      join(dir, 'CHANGELOG.md'),
      `# Changelog\n\n## Unreleased\n\n## ${version} - 2026-12-01\n\n- an entry\n`,
    ),
  );
  const commit = sh(dir, 'rev-parse', 'HEAD');
  const files = join(dir, '..', 'artifact');
  mkdirSync(files);
  const file = name => tarballName(name, version);
  const sri = {};
  for (const name of NAMES) {
    const peers = name === 'swiftplot' ? {} : { peerDependencies: { swiftplot: `^${version}` } };
    const bytes = tar({
      'package/package.json': JSON.stringify({ name, version, ...peers }),
      'package/README.md': 'readme\n',
      'package/LICENSE': 'MIT\n',
      'package/dist/index.js': `export const name = '${name}';\n`,
      'package/dist/index.d.ts': 'export declare const name: string;\n',
      ...(name === 'swiftplot'
        ? { 'package/dist/schema.json': '{}\n', 'package/llms-full.txt': 'guide\n' }
        : { 'package/styles.css': '\n' }),
    });
    sri[name] = integrity(bytes);
    writeFileSync(join(files, file(name)), bytes);
  }
  writeSums(files);
  const assetNames = [SUMS, ...NAMES.map(file)].sort();
  const asset = name => ({ name, bytes: readFileSync(join(files, name)) });
  const ours = { repository: `https://github.com/${REPO}`, path: WORKFLOW, commit };
  const state = { remote: origin, releases: [], npm: {}, provenance: ours };
  const key = name => `${name}@${version}`;
  const onNpm = (name, over = {}) =>
    (state.npm[key(name)] = { integrity: sri[name], public: true, provenance: ours, ...over });
  const tagAt = () => sh(origin, 'for-each-ref', '--format=%(objectname)', `refs/tags/v${version}`);
  const tagHere = (tag = `v${version}`) => sh(dir, 'push', 'origin', `HEAD:refs/tags/${tag}`);

  let clock = 0;
  const go = async ({ digest = sha256(readFileSync(join(files, SUMS))), onSleep, fetch } = {}) => {
    const gh = fakeGh(state);
    const npm = fakeNpm(state);
    const writes = [];
    const run = (command, args, options = {}) => {
      if (command === 'gh') {
        if (args[0] === 'api' && args.includes('--method')) writes.push('tag');
        if (args[0] === 'release')
          writes.push(
            [args[1], { upload: basename(args[3] ?? ''), 'delete-asset': args[3] }[args[1]]]
              .filter(Boolean)
              .join(' '),
          );
        return gh(args, options);
      }
      if (command === 'npm') {
        if (args[0] === 'publish') writes.push(`publish ${args[1]}`);
        return npm(args, options);
      }
      assert.equal(command, 'git');
      assert.notEqual(args[0], 'push');
      return realRun(command, args, options);
    };
    const printed = [];
    try {
      const url = await publish({
        dir,
        run,
        repo: REPO,
        commit,
        files,
        digest,
        print: line => printed.push(line),
        sleep: async ms => {
          clock += ms;
          onSleep?.();
        },
        now: () => clock,
        fetch: fetch ?? fakeRegistry(state),
        npmCommand: ['npm'],
      });
      return { url, writes, printed };
    } catch (error) {
      return { error, writes, printed };
    }
  };
  const complete = ({ prerelease = false } = {}) => {
    assert.equal(tagAt(), commit);
    for (const name of NAMES) assert.equal(state.npm[key(name)]?.integrity, sri[name]);
    assert.equal(state.releases.length, 1);
    const [release] = state.releases;
    assert.equal(release.draft, false);
    assert.equal(release.prerelease, prerelease);
    assert.equal(release.notes, '- an entry');
    assert.deepEqual(
      release.assets.map(a => [a.name, sha256(a.bytes)]).sort(),
      assetNames.map(name => [name, sha256(asset(name).bytes)]),
    );
  };
  return {
    dir,
    commit,
    files,
    state,
    sri,
    file,
    assetNames,
    asset,
    key,
    onNpm,
    tagAt,
    tagHere,
    go,
    complete,
    version,
  };
}

const RELEASE = s => ['create', ...s.assetNames.map(name => `upload ${name}`), 'edit'];
const PUBLISHES = s => NAMES.map(name => `publish ./${s.file(name)}`);
const done = s => NAMES.forEach(name => s.onNpm(name));

test('a clean run tags, publishes core, React and Vue in order, then makes the Release', async t => {
  for (const version of ['0.1.0', '0.1.0-rc.0'])
    await t.test(version, async t => {
      const s = setup(t, version);
      const { error, writes, url } = await s.go();
      assert.ifError(error);
      assert.equal(url, `https://github.com/${REPO}/releases/tag/v${version}`);
      assert.deepEqual(writes, ['tag', ...PUBLISHES(s), ...RELEASE(s)]);
      const calls = s.state.npmCalls.filter(call => call.args[0] === 'publish');
      assert.deepEqual(
        calls.map(call => call.args),
        NAMES.map(name => [
          'publish',
          `./${s.file(name)}`,
          '--access',
          'public',
          '--provenance',
          '--dry-run=false',
          '--logs-max=50',
          '--registry',
          REGISTRY,
          `--@swiftplot:registry=${REGISTRY}`,
          ...(version.includes('-') ? ['--tag', 'next'] : []),
        ]),
      );
      s.complete({ prerelease: version.includes('-') });
    });
});

test('a tag already at the commit is accepted; one elsewhere stops with nothing written', async t => {
  await t.test('at the commit', async t => {
    const s = setup(t);
    s.tagHere();
    const { error, writes } = await s.go();
    assert.ifError(error);
    assert.deepEqual(writes, [...PUBLISHES(s), ...RELEASE(s)]);
    s.complete();
  });
  await t.test('elsewhere', async t => {
    const s = setup(t);
    sh(s.dir, 'commit', '--allow-empty', '-m', 'other');
    s.tagHere();
    const { error, writes } = await s.go();
    assert.match(
      error.message,
      /the tag v0\.1\.0 on origin is on [0-9a-f]+, not [0-9a-f]+; nothing was written/,
    );
    assert.deepEqual(writes, []);
  });
});

test('a tag request whose response was lost is seen as present on the re-run', async t => {
  const s = setup(t);
  s.state.fail = args => (args.includes('--method') ? 'after' : undefined);
  const first = await s.go();
  assert.match(first.error.message, /creating the tag v0\.1\.0 on [0-9a-f]+ on GitHub failed; run again/);
  assert.deepEqual(first.writes, ['tag']);
  s.state.fail = undefined;
  const { error, writes } = await s.go();
  assert.ifError(error);
  assert.deepEqual(writes, [...PUBLISHES(s), ...RELEASE(s)]);
  s.complete();
});

test('a version on npm with our bytes and our provenance is skipped', async t => {
  const s = setup(t);
  s.onNpm('swiftplot');
  const { error, writes } = await s.go();
  assert.ifError(error);
  assert.deepEqual(writes, ['tag', ...PUBLISHES(s).slice(1), ...RELEASE(s)]);
  s.complete();
});

test("a version on npm that is not this run's stops before anything later", async t => {
  const other = { repository: `https://github.com/${REPO}`, path: WORKFLOW, commit: 'f'.repeat(40) };
  for (const [what, entry, said] of [
    [
      'other bytes',
      s => ({ integrity: s.sri['@swiftplot/vue'] }),
      /npm has swiftplot@0\.1\.0 with another integrity/,
    ],
    [
      'no provenance',
      () => ({ provenance: undefined }),
      /npm shows swiftplot@0\.1\.0, and its provenance never appeared after 10 minutes/,
    ],
    [
      'another workflow',
      () => ({ provenance: { ...other, commit: undefined, path: '.github/workflows/ci.yml' } }),
      /built by \.github\/workflows\/ci\.yml, not \.github\/workflows\/release\.yml/,
    ],
    ['another commit', () => ({ provenance: other }), /built from f{40}, not [0-9a-f]{40}/],
    [
      'another repository',
      s => ({ provenance: { ...other, repository: 'https://github.com/someone/fork', commit: s.commit } }),
      /built in https:\/\/github\.com\/someone\/fork/,
    ],
  ])
    await t.test(what, async t => {
      const s = setup(t);
      s.onNpm('swiftplot', entry(s));
      const { error, writes } = await s.go();
      assert.match(error.message, said);
      assert.deepEqual(writes, ['tag']);
      assert.deepEqual(s.state.releases, []);
    });
});

test('a finished release run again changes nothing', async t => {
  const s = setup(t);
  assert.ifError((await s.go()).error);
  const { error, writes } = await s.go();
  assert.ifError(error);
  assert.deepEqual(writes, []);
  s.complete();
});

test('a Release in a partial state is completed if it is a draft, and left alone if published', async t => {
  const cases = [
    {
      name: 'interrupted during the asset upload',
      before: s => {
        let uploads = 0;
        s.state.fail = args => (args[1] === 'upload' && ++uploads === 2 ? 'before' : undefined);
      },
      first: /gh release upload .* failed: connection reset/,
      writes: s => [...s.assetNames.slice(1).map(name => `upload ${name}`), 'edit'],
    },
    {
      name: 'a draft with a wrong asset',
      release: s => ({
        draft: true,
        assets: s.assetNames.map(n =>
          n === s.assetNames[1] ? { name: n, bytes: Buffer.from('other') } : s.asset(n),
        ),
      }),
      writes: s => [`delete-asset ${s.assetNames[1]}`, `upload ${s.assetNames[1]}`, 'edit'],
    },
    {
      name: 'a draft with the wrong pre-release flag',
      release: s => ({ draft: true, prerelease: true, assets: s.assetNames.map(s.asset) }),
      writes: () => ['edit'],
    },
    {
      name: 'a published Release with a wrong asset',
      release: s => ({
        draft: false,
        assets: s.assetNames.map(n =>
          n === s.assetNames[1] ? { name: n, bytes: Buffer.from('other') } : s.asset(n),
        ),
      }),
      error:
        /the published release v0\.1\.0 is not the one confirmed, and this command never changes it:\n {2}\S+ is not the expected/,
    },
    {
      name: 'a published Release with the wrong pre-release flag',
      release: s => ({ draft: false, prerelease: true, assets: s.assetNames.map(s.asset) }),
      error: /it is marked as a pre-release/,
    },
  ];
  for (const c of cases)
    await t.test(c.name, async t => {
      const s = setup(t);
      if (c.release) {
        s.tagHere();
        done(s);
        s.state.releases.push({ tag: 'v0.1.0', notes: 'stale', ...c.release(s) });
      }
      if (c.before) {
        c.before(s);
        assert.match((await s.go()).error.message, c.first);
        s.state.fail = undefined;
      }
      const { error, writes } = await s.go();
      if (c.error) {
        assert.match(error.message, c.error);
        assert.deepEqual(writes, []);
        return;
      }
      assert.ifError(error);
      assert.deepEqual(writes, c.writes(s));
      s.complete();
    });
});

test("an artifact that does not match the pack job's digest stops before anything", async t => {
  const s = setup(t);
  const { error, writes } = await s.go({ digest: '0'.repeat(64) });
  assert.match(
    error.message,
    new RegExp(`SHA256SUMS in .* has sha256 [0-9a-f]{64}, not 0{64} that the pack job gave`),
  );
  assert.deepEqual(writes, []);
  assert.deepEqual(s.state.npmCalls ?? [], []);
});

test('a tarball that does not match SHA256SUMS stops before anything', async t => {
  const s = setup(t);
  writeFileSync(join(s.files, s.file('@swiftplot/vue')), 'other');
  const { error, writes } = await s.go();
  assert.match(error.message, /swiftplot-vue-0\.1\.0\.tgz does not match its SHA-256/);
  assert.deepEqual(writes, []);
});

test('a missing CHANGELOG.md stops before anything, naming the fix', async t => {
  const s = setup(t);
  rmSync(join(s.dir, 'CHANGELOG.md'));
  const { error, writes } = await s.go();
  assert.match(
    error.message,
    /CHANGELOG\.md has no entries for 0\.1\.0; add them under "## 0\.1\.0" on main/,
  );
  assert.deepEqual(writes, []);
});

test('a strictly newer version released while this run waited stops before the tag', async t => {
  const s = setup(t);
  s.tagHere('v0.2.0');
  const { error, writes } = await s.go();
  assert.match(
    error.message,
    /v0\.2\.0 was released above 0\.1\.0, so 0\.1\.0 would move latest back; nothing was tagged/,
  );
  assert.deepEqual(writes, []);
  assert.equal(s.tagAt(), '');
});

test('a lower version on origin does not stop the run', async t => {
  const s = setup(t, '0.2.0');
  s.tagHere('v0.1.0');
  const { error } = await s.go();
  assert.ifError(error);
  s.complete();
});

test('a core accepted and not public within the wait publishes no wrapper', async t => {
  const s = setup(t);
  s.state.staged = true;
  const { error, writes } = await s.go();
  assert.match(
    error.message,
    /npm accepted swiftplot-0\.1\.0\.tgz, and swiftplot@0\.1\.0 is not public after 10 minutes, so no wrapper was published; re-run the failed jobs once npm view swiftplot@0\.1\.0 shows it/,
  );
  assert.deepEqual(writes, ['tag', PUBLISHES(s)[0]]);
});

test('a core that becomes public during the wait lets the wrappers go', async t => {
  const s = setup(t);
  s.state.staged = true;
  let sleeps = 0;
  const onSleep = () => {
    if (++sleeps >= 3) for (const entry of Object.values(s.state.npm)) entry.public = true;
  };
  const { error, writes } = await s.go({ onSleep });
  assert.ifError(error);
  assert.equal(sleeps, 5);
  assert.deepEqual(writes, ['tag', ...PUBLISHES(s), ...RELEASE(s)]);
});

test('a core publish whose response was lost but is public goes on', async t => {
  const s = setup(t);
  s.state.npmFail = args => (args[1] === `./${s.file('swiftplot')}` ? 'after' : undefined);
  const { error, writes } = await s.go();
  assert.ifError(error);
  assert.deepEqual(writes, ['tag', ...PUBLISHES(s), ...RELEASE(s)]);
});

test('a core publish that failed while npm shows our bytes from elsewhere stops', async t => {
  for (const [what, provenance, said] of [
    [
      'no provenance',
      undefined,
      /npm shows swiftplot@0\.1\.0, and its provenance never appeared after 10 minutes/,
    ],
    [
      'another workflow',
      s => ({ repository: `https://github.com/${REPO}`, path: '.github/workflows/ci.yml', commit: s.commit }),
      /npm has swiftplot@0\.1\.0 with the same bytes, and it is not this run's:\n.*built by \.github\/workflows\/ci\.yml/,
    ],
  ])
    await t.test(what, async t => {
      const s = setup(t);
      s.state.provenance = provenance?.(s);
      s.state.npmFail = args => (args[1] === `./${s.file('swiftplot')}` ? 'after' : undefined);
      const { error, writes } = await s.go();
      assert.match(error.message, said);
      assert.deepEqual(writes, ['tag', PUBLISHES(s)[0]]);
      assert.deepEqual(s.state.releases, []);
    });
});

test('a failed core publish publishes no wrapper', async t => {
  const s = setup(t);
  s.state.npmFail = () => 'before';
  const { error, writes } = await s.go();
  assert.match(
    error.message,
    /npm publish of swiftplot-0\.1\.0\.tgz failed and swiftplot@0\.1\.0 is not on npm after 10 minutes, so no wrapper was published; if npm accepted it, re-run the failed jobs once npm view swiftplot@0\.1\.0 shows it, or else fix the cause and re-run them/,
  );
  assert.deepEqual(writes, ['tag', PUBLISHES(s)[0]]);
});

test('a wrapper that fails after the core is public stops, and the re-run finishes', async t => {
  const s = setup(t);
  s.state.npmFail = args => (args[1] === `./${s.file('@swiftplot/react')}` ? 'before' : undefined);
  const first = await s.go();
  assert.match(
    first.error.message,
    /npm publish of swiftplot-react-0\.1\.0\.tgz failed after swiftplot@0\.1\.0 went public, and @swiftplot\/react@0\.1\.0 is not on npm after 10 minutes; re-run the failed jobs/,
  );
  assert.deepEqual(first.writes, ['tag', ...PUBLISHES(s).slice(0, 2)]);
  assert.deepEqual(s.state.releases, []);
  s.state.npmFail = undefined;
  const { error, writes } = await s.go();
  assert.ifError(error);
  assert.deepEqual(writes, [...PUBLISHES(s).slice(1), ...RELEASE(s)]);
  s.complete();
});

test('attestations that npm serves only after the version are waited for', async t => {
  const lagging = (s, misses) => {
    const registry = fakeRegistry(s.state);
    let looks = 0;
    return async url => (++looks <= misses ? { ok: false, status: 404 } : registry(url));
  };
  await t.test('served on a later look', async t => {
    const s = setup(t);
    let sleeps = 0;
    const { error, writes } = await s.go({ fetch: lagging(s, 2), onSleep: () => sleeps++ });
    assert.ifError(error);
    assert.equal(sleeps, 2);
    assert.deepEqual(writes, ['tag', ...PUBLISHES(s), ...RELEASE(s)]);
    s.complete();
  });
  await t.test('URL not yet in npm view', async t => {
    const s = setup(t);
    let misses = 1;
    s.state.npmViewFail = args => args[2] === 'dist.attestations.url' && misses-- > 0;
    let sleeps = 0;
    const { error, writes } = await s.go({ onSleep: () => sleeps++ });
    assert.ifError(error);
    assert.equal(sleeps, 1);
    assert.deepEqual(writes, ['tag', ...PUBLISHES(s), ...RELEASE(s)]);
    s.complete();
  });
  await t.test('URL empty in npm view at first', async t => {
    const s = setup(t);
    const ours = s.state.provenance;
    s.state.provenance = undefined;
    let sleeps = 0;
    const onSleep = () => {
      if (++sleeps === 2) s.state.npm[s.key('swiftplot')].provenance = s.state.provenance = ours;
    };
    const { error, writes } = await s.go({ onSleep });
    assert.ifError(error);
    assert.equal(sleeps, 2);
    assert.deepEqual(writes, ['tag', ...PUBLISHES(s), ...RELEASE(s)]);
    s.complete();
  });
  await t.test('never served', async t => {
    const s = setup(t);
    const { error, writes } = await s.go({ fetch: lagging(s, Infinity) });
    assert.match(
      error.message,
      /npm shows swiftplot@0\.1\.0, and its attestations are not served after 10 minutes; re-run the failed jobs once they are/,
    );
    assert.deepEqual(writes, ['tag', PUBLISHES(s)[0]]);
  });
});

const other = () => ({ repository: `https://github.com/${REPO}`, path: WORKFLOW, commit: 'f'.repeat(40) });

test('a wrapper npm accepted is waited for and checked before the Release', async t => {
  const react = s => `./${s.file('@swiftplot/react')}`;
  const stageReact = s => (s.state.npmFail = args => void (s.state.staged = args[1] === react(s)));
  await t.test('never public', async t => {
    const s = setup(t);
    stageReact(s);
    const { error, writes } = await s.go();
    assert.match(
      error.message,
      /npm accepted swiftplot-react-0\.1\.0\.tgz, and @swiftplot\/react@0\.1\.0 is not public after 10 minutes; re-run the failed jobs once npm view @swiftplot\/react@0\.1\.0 shows it/,
    );
    assert.deepEqual(writes, ['tag', ...PUBLISHES(s).slice(0, 2)]);
    assert.deepEqual(s.state.releases, []);
  });
  await t.test('public later, from another run', async t => {
    const s = setup(t);
    stageReact(s);
    const onSleep = () => s.onNpm('@swiftplot/react', { provenance: other(s) });
    const { error, writes } = await s.go({ onSleep });
    assert.match(
      error.message,
      /npm has @swiftplot\/react@0\.1\.0 with the same bytes, and it is not this run's/,
    );
    assert.deepEqual(writes, ['tag', ...PUBLISHES(s).slice(0, 2)]);
    assert.deepEqual(s.state.releases, []);
  });
});

test('a re-run whose publish npm refuses as already staged waits for that version', async t => {
  for (const [what, provenance, said] of [
    ['ours', () => undefined],
    [
      'from another run',
      other,
      /npm has @swiftplot\/react@0\.1\.0 with the same bytes, and it is not this run's/,
    ],
  ])
    await t.test(what, async t => {
      const s = setup(t);
      s.tagHere();
      s.onNpm('swiftplot');
      s.onNpm('@swiftplot/react', { public: false, ...(provenance(s) && { provenance: provenance(s) }) });
      let sleeps = 0;
      const onSleep = () => {
        if (++sleeps === 2) s.state.npm[s.key('@swiftplot/react')].public = true;
      };
      const { error, writes } = await s.go({ onSleep });
      assert.equal(sleeps, 2);
      if (said) {
        assert.match(error.message, said);
        assert.deepEqual(writes, [PUBLISHES(s)[1]]);
        return;
      }
      assert.ifError(error);
      assert.deepEqual(writes, [...PUBLISHES(s).slice(1), ...RELEASE(s)]);
      s.complete();
    });
});

test('ci-publish.mjs loads without node_modules, as in the publish job', t => {
  const dir = mkdtempSync(join(tmpdir(), 'swiftplot-ci-publish-bare-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const scripts = dirname(fileURLToPath(import.meta.url));
  for (const name of readdirSync(scripts).filter(n => n.endsWith('.mjs') && !n.endsWith('.test.mjs')))
    copyFileSync(join(scripts, name), join(dir, name));
  const out = realRun(process.execPath, ['-e', 'await import("./ci-publish.mjs")', '--input-type=module'], {
    cwd: dir,
  });
  assert.equal(out.code, 0, out.stderr);
});
