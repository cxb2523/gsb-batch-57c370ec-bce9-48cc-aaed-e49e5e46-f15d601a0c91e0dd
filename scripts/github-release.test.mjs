import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test from 'node:test';
import { sha256 } from './check-tarballs.mjs';
import { githubRelease } from './github-release.mjs';
import { run as realRun } from './prepare.mjs';
import { fakeGh, gitRepo, sh } from './testing.mjs';

const NAMES = ['SHA256SUMS', 'swiftplot-0.1.0.tgz', 'swiftplot-react-0.1.0.tgz', 'swiftplot-vue-0.1.0.tgz'];

function setup(t, filesName = 'files') {
  const { dir, origin } = gitRepo(t, 'swiftplot-github-release-test-', dir =>
    writeFileSync(join(dir, 'README.md'), 'readme\n'),
  );
  const commit = sh(dir, 'rev-parse', 'HEAD');
  const files = join(dir, '..', filesName);
  mkdirSync(files);
  for (const name of NAMES) writeFileSync(join(files, name), `the bytes of ${name}\n`);
  const bytes = name => readFileSync(join(files, name));
  const listing = NAMES.map(name => ({ name, size: bytes(name).length, sha256: sha256(bytes(name)) }));
  const state = { remote: origin, releases: [] };
  const tagAt = () => sh(origin, 'for-each-ref', '--format=%(objectname)', 'refs/tags/v0.1.0');
  const asset = name => ({ name, bytes: bytes(name) });

  const go = async ({ prerelease = false, after } = {}) => {
    const temp = mkdtempSync(join(tmpdir(), 'swiftplot-github-release-temp-'));
    t.after(() => rmSync(temp, { recursive: true, force: true }));
    const gh = fakeGh(state);
    const writes = [];
    const sleeps = [];
    const run = (command, args, options) => {
      if (command === 'gh' && args[0] === 'release' && state.releases[0]?.draft === false)
        writes.push(`${args[1]} while published`);
      if (command === 'gh' && args[0] === 'release')
        writes.push(
          [args[1], { upload: basename(args[3]), 'delete-asset': args[3] }[args[1]]]
            .filter(Boolean)
            .join(' '),
        );
      if (command === 'gh' && args[0] === 'api' && args.includes('--method')) writes.push('tag');
      if (command === 'gh') {
        const out = gh(args, options);
        after?.(args);
        return out;
      }
      assert.equal(command, 'git');
      assert.notEqual(args[0], 'push');
      return realRun(command, args, options);
    };
    try {
      const url = await githubRelease({
        dir,
        run,
        repo: 'GusevP/swiftplot',
        version: '0.1.0',
        commit,
        prerelease,
        notes: '- an entry\n',
        files,
        listing,
        temp,
        print: () => {},
        sleep: async ms => void sleeps.push(ms),
      });
      return { url, writes, sleeps };
    } catch (error) {
      return { error, writes, sleeps };
    }
  };
  const complete = () => {
    const [release] = state.releases;
    assert.equal(state.releases.length, 1);
    assert.equal(release.draft, false);
    assert.deepEqual(
      release.assets.map(a => [a.name, sha256(a.bytes)]).sort(),
      listing.map(f => [f.name, f.sha256]),
    );
  };
  const tagHere = () => sh(dir, 'push', 'origin', 'HEAD:refs/tags/v0.1.0');
  return { dir, commit, state, tagAt, asset, go, complete, tagHere };
}

const FULL = ['create', ...NAMES.map(name => `upload ${name}`), 'edit'];

test('a missing tag is created on origin on the release commit, and no local tag is made', async t => {
  const s = setup(t);
  const { url, writes, error } = await s.go();
  assert.ifError(error);
  assert.equal(url, 'https://github.com/GusevP/swiftplot/releases/tag/v0.1.0');
  assert.deepEqual(writes, ['tag', ...FULL]);
  assert.equal(s.tagAt(), s.commit);
  assert.equal(sh(s.dir, 'tag', '--list'), '');
  s.complete();
  assert.equal(s.state.releases[0].prerelease, false);
  assert.equal(s.state.releases[0].notes, '- an entry\n');
});

test('a tag already on the release commit is left alone', async t => {
  const s = setup(t);
  s.tagHere();
  const { writes, error } = await s.go();
  assert.ifError(error);
  assert.deepEqual(writes, FULL);
  s.complete();
});

test('a tag on another commit stops with no write', async t => {
  const s = setup(t);
  sh(s.dir, 'commit', '--allow-empty', '-m', 'other');
  const other = sh(s.dir, 'rev-parse', 'HEAD');
  s.tagHere();
  const { writes, error } = await s.go();
  assert.match(error.message, new RegExp(`the tag v0\\.1\\.0 on origin is on ${other}, not ${s.commit}`));
  assert.deepEqual(writes, []);
  assert.deepEqual(s.state.releases, []);
});

test('a draft with other notes is published with the confirmed notes', async t => {
  const s = setup(t);
  s.tagHere();
  s.state.releases.push({ tag: 'v0.1.0', draft: true, notes: 'stale\n', assets: NAMES.map(s.asset) });
  const { writes, error } = await s.go();
  assert.ifError(error);
  assert.deepEqual(writes, ['edit']);
  s.complete();
  assert.equal(s.state.releases[0].notes, '- an entry\n');
});

test('a draft published by another run after the last upload is only checked', async t => {
  const s = setup(t);
  s.tagHere();
  const after = args => {
    if (args[1] === 'upload' && args[3] === NAMES.at(-1)) s.state.releases[0].draft = false;
  };
  const { writes, error } = await s.go({ after });
  assert.ifError(error);
  assert.deepEqual(writes, FULL.slice(0, -1));
  s.complete();
});

test('a draft published by another run between two uploads gets no more writes', async t => {
  const s = setup(t);
  s.tagHere();
  const after = args => {
    if (args[1] === 'upload' && args[3] === NAMES[1]) s.state.releases[0].draft = false;
  };
  const { writes, error } = await s.go({ after });
  assert.match(error.message, /the published release v0\.1\.0 is not the one confirmed/);
  assert.deepEqual(writes, FULL.slice(0, 3));
});

test('a tag moved during the uploads stops before publishing', async t => {
  const s = setup(t);
  s.tagHere();
  sh(s.dir, 'commit', '--allow-empty', '-m', 'other');
  s.state.fail = args => {
    if (args[1] === 'upload' && args[3] === NAMES.at(-1))
      sh(s.dir, 'push', '--force', 'origin', 'HEAD:refs/tags/v0.1.0');
  };
  const { writes, error } = await s.go();
  assert.match(
    error.message,
    /the draft release v0\.1\.0 was not published:\n {2}the tag v0\.1\.0 is on [0-9a-f]+, not /,
  );
  assert.deepEqual(writes, FULL.slice(0, -1));
  assert.equal(s.state.releases[0].draft, true);
});

test('a cache under a directory with "#" in its name is uploaded on a retry', async t => {
  const s = setup(t, 'C#');
  let uploads = 0;
  s.state.fail = args => (args[1] === 'upload' && ++uploads === 2 ? 'before' : undefined);
  assert.match((await s.go()).error.message, /connection reset/);
  s.state.fail = undefined;
  const { writes, error } = await s.go();
  assert.ifError(error);
  assert.deepEqual(writes, [...NAMES.slice(1).map(name => `upload ${name}`), 'edit']);
  s.complete();
});

test('a tag request whose response was lost is seen as present on the next run', async t => {
  const s = setup(t);
  s.state.fail = args => (args.includes('--method') ? 'after' : undefined);
  const first = await s.go();
  assert.match(first.error.message, /creating the tag v0\.1\.0 on [0-9a-f]+ on GitHub failed; run again/);
  assert.deepEqual(first.writes, ['tag']);
  assert.equal(s.tagAt(), s.commit);
  s.state.fail = undefined;
  const second = await s.go();
  assert.ifError(second.error);
  assert.deepEqual(second.writes, FULL);
  s.complete();
});

for (const [when, uploaded] of [
  ['before', 1],
  ['after', 2],
]) {
  test(`an upload interrupted ${when} it reached GitHub is finished by the next run`, async t => {
    const s = setup(t);
    let uploads = 0;
    s.state.fail = args => (args[1] === 'upload' && ++uploads === 2 ? when : undefined);
    const first = await s.go();
    assert.match(first.error.message, /gh release upload .* failed: connection reset/);
    assert.deepEqual(first.writes, ['tag', 'create', `upload ${NAMES[0]}`, `upload ${NAMES[1]}`]);
    assert.equal(s.state.releases[0].draft, true);
    assert.equal(s.state.releases[0].assets.length, uploaded);

    s.state.fail = undefined;
    const second = await s.go();
    assert.ifError(second.error);
    assert.deepEqual(second.writes, [...NAMES.slice(uploaded).map(name => `upload ${name}`), 'edit']);
    s.complete();
  });
}

test('a stub or an asset with the wrong digest in the draft is deleted and uploaded again', async t => {
  const s = setup(t);
  s.tagHere();
  s.state.releases.push({
    tag: 'v0.1.0',
    draft: true,
    assets: [
      { ...s.asset(NAMES[0]), state: 'starter' },
      { ...s.asset(NAMES[1]), digest: `sha256:${'0'.repeat(64)}` },
      s.asset(NAMES[2]),
      s.asset(NAMES[3]),
    ],
  });
  const { writes, error } = await s.go();
  assert.ifError(error);
  assert.deepEqual(writes, [
    `delete-asset ${NAMES[0]}`,
    `upload ${NAMES[0]}`,
    `delete-asset ${NAMES[1]}`,
    `upload ${NAMES[1]}`,
    'edit',
  ]);
  s.complete();
});

test('an asset GitHub still lists after its deletion is waited for, and never uploaded over', async t => {
  const stub = s => ({ tag: 'v0.1.0', draft: true, assets: [{ ...s.asset(NAMES[0]), state: 'starter' }] });
  await t.test('gone on a later look', async t => {
    const s = setup(t);
    s.tagHere();
    s.state.releases.push(stub(s));
    s.state.lag = args => args[1] === 'delete-asset';
    const { writes, error, sleeps } = await s.go();
    assert.ifError(error);
    assert.equal(sleeps.length, 1);
    assert.deepEqual(writes, [`delete-asset ${NAMES[0]}`, ...NAMES.map(name => `upload ${name}`), 'edit']);
    s.complete();
  });
  await t.test('still listed', async t => {
    const s = setup(t);
    s.tagHere();
    s.state.releases.push(stub(s));
    const before = structuredClone(s.state.releases);
    let deleted = false;
    const after = args => {
      deleted ||= args[1] === 'delete-asset';
      if (deleted) s.state.stale = structuredClone(before);
    };
    const { writes, error } = await s.go({ after });
    assert.match(
      error.message,
      /GitHub still lists SHA256SUMS in the draft release v0\.1\.0 after deleting it; .*the Release was not published/,
    );
    assert.deepEqual(writes, [`delete-asset ${NAMES[0]}`]);
  });
});

test('an unexpected asset in the draft stops the command, names it and publishes nothing', async t => {
  const s = setup(t);
  s.tagHere();
  s.state.releases.push({
    tag: 'v0.1.0',
    draft: true,
    assets: [...NAMES.map(s.asset), { name: 'notes.txt', bytes: Buffer.from('x') }],
  });
  const { writes, error } = await s.go();
  assert.match(error.message, /not expected: "notes\.txt".*the Release was not published/);
  assert.deepEqual(writes, []);
  assert.equal(s.state.releases[0].draft, true);
});

test('a complete published release is left as it is', async t => {
  const s = setup(t);
  s.tagHere();
  s.state.releases.push({ tag: 'v0.1.0', draft: false, assets: NAMES.map(s.asset) });
  const { writes, error, url } = await s.go();
  assert.ifError(error);
  assert.equal(url, 'https://github.com/GusevP/swiftplot/releases/tag/v0.1.0');
  assert.deepEqual(writes, []);
});

test('a published release that differs stops, says what differs and writes nothing', async t => {
  const cases = [
    {
      name: 'two of the three tarballs',
      assets: s => NAMES.filter(n => n !== 'swiftplot-vue-0.1.0.tgz').map(s.asset),
      error: /swiftplot-vue-0\.1\.0\.tgz is missing/,
    },
    {
      name: 'a differing asset',
      assets: s => NAMES.map(n => (n === NAMES[1] ? { name: n, bytes: Buffer.from('other') } : s.asset(n))),
      error: new RegExp(
        `${NAMES[1].replaceAll('.', '\\.')} is not the expected \\d+ bytes with sha256 [0-9a-f]{64}`,
      ),
    },
    {
      name: 'an extra asset',
      assets: s => [...NAMES.map(s.asset), { name: 'notes.txt', bytes: Buffer.from('x') }],
      error: /"notes\.txt" is not expected/,
    },
    {
      name: 'a wrong pre-release flag',
      prerelease: true,
      error: /it is marked as a pre-release/,
    },
    {
      name: 'a tag on another commit',
      setup: s => {
        sh(s.dir, 'commit', '--allow-empty', '-m', 'other');
        s.tagHere();
      },
      error: /the tag v0\.1\.0 on origin is on [0-9a-f]+, not /,
    },
  ];
  for (const c of cases)
    await t.test(c.name, async t => {
      const s = setup(t);
      (c.setup ?? s.tagHere)(s);
      s.state.releases.push({
        tag: 'v0.1.0',
        draft: false,
        prerelease: c.prerelease ?? false,
        assets: (c.assets ?? (s => NAMES.map(s.asset)))(s),
      });
      const { writes, error } = await s.go();
      assert.match(error.message, c.error);
      assert.deepEqual(writes, []);
    });
});

test('a write GitHub lists only on the second lookup is waited for', async t => {
  for (const [what, lag] of [
    ['the draft just created', args => args[1] === 'create'],
    ['the last asset just uploaded', args => args[1] === 'upload' && args[3] === NAMES.at(-1)],
    ['the release just published', args => args[1] === 'edit'],
  ])
    await t.test(what, async t => {
      const s = setup(t);
      s.state.lag = lag;
      const { writes, error, sleeps } = await s.go();
      assert.ifError(error);
      assert.deepEqual(writes, ['tag', ...FULL]);
      assert.equal(sleeps.length, 1);
      s.complete();
    });
});
