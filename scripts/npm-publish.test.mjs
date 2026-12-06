import assert from 'node:assert/strict';
import test from 'node:test';
import { attestationsUrl, integrity, published } from './npm-publish.mjs';
import { fakeNpm } from './testing.mjs';

const SRI = integrity(Buffer.from('bytes'));
const view = (state, wrap = out => out) => {
  const npm = fakeNpm(state);
  return published({
    run: (command, args, options) => wrap(npm(args, options), args),
    npmCommand: ['npm'],
    cwd: '.',
    name: 'swiftplot',
    version: '0.1.0',
  });
};

test('a version npm shows gives its integrity, and E404 gives null', () => {
  assert.equal(view({ npm: { 'swiftplot@0.1.0': { integrity: SRI, public: true } } }), SRI);
  assert.equal(view({}), null);
});

test('an answer from npm view that is neither an integrity nor E404 stops', () => {
  assert.throws(
    () => view({}, () => ({ code: 1, stdout: '{"error":{"code":"E401"}}', stderr: '' })),
    /npm view swiftplot@0\.1\.0 gave no integrity and no E404 \(exit 1\); npm printed:\n\{"error":\{"code":"E401"\}\}$/,
  );
});

test('an integrity npm view wraps in a list counts as that integrity', () => {
  const state = { npm: { 'swiftplot@0.1.0': { integrity: SRI, public: true } } };
  assert.equal(
    view(state, out => ({ ...out, stdout: `[${out.stdout.trim()}]` })),
    SRI,
  );
});

test('an attestations URL npm view wraps in a list counts as that URL', () => {
  const url = 'https://registry.npmjs.org/-/npm/v1/attestations/swiftplot@0.1.0';
  assert.equal(
    attestationsUrl({
      run: () => ({ code: 0, stdout: `[${JSON.stringify(url)}]\n`, stderr: '' }),
      npmCommand: ['npm'],
      cwd: '.',
      name: 'swiftplot',
      version: '0.1.0',
    }),
    url,
  );
});
