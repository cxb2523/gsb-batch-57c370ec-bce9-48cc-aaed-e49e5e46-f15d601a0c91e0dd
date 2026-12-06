import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { noNotes, notesOf } from './changelog.mjs';
import { check, describe, PACKAGES, sha256, SUMS, verify } from './check-tarballs.mjs';
import { createTag, githubRelease } from './github-release.mjs';
import { attestationsUrl, integrity, npm, publishArgs, published, REGISTRY } from './npm-publish.mjs';
import { remoteTags, run as realRun } from './prepare.mjs';
import { monotonic } from './version.mjs';

const POLL = 10_000;
const LIMIT = 10 * 60_000;
const WORKFLOW = '.github/workflows/release.yml';
const SLSA = 'https://slsa.dev/provenance/v1';
const ATTESTATIONS = `${REGISTRY}-/npm/v1/attestations/`;

async function provenanceProblems({ run, npmCommand, cwd, name, version, ours, repo, commit, fetch }) {
  const url = attestationsUrl({ run, npmCommand, cwd, name, version });
  // npm can list a version before its attestations URL, and that URL before its endpoint serves it.
  if (!url) return null;
  if (!url.startsWith(ATTESTATIONS))
    return [`its attestations are at ${JSON.stringify(url)}, not under ${ATTESTATIONS}`];
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const { attestations } = await response.json();
  const payload = attestations?.find(a => a?.predicateType === SLSA)?.bundle?.dsseEnvelope?.payload;
  if (!payload) return ['it has no SLSA provenance'];
  const statement = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
  const build = statement.predicate?.buildDefinition;
  const workflow = build?.externalParameters?.workflow;
  const problems = [];
  const sha512 = Buffer.from(ours.slice('sha512-'.length), 'base64').toString('hex');
  if (statement.subject?.[0]?.digest?.sha512 !== sha512) problems.push('its provenance is for other bytes');
  if (workflow?.repository !== `https://github.com/${repo}`)
    problems.push(`it was built in ${workflow?.repository}, not https://github.com/${repo}`);
  if (workflow?.path !== WORKFLOW) problems.push(`it was built by ${workflow?.path}, not ${WORKFLOW}`);
  const built = build?.resolvedDependencies?.[0]?.digest?.gitCommit;
  if (built !== commit) problems.push(`it was built from ${built}, not ${commit}`);
  return problems;
}

export async function publish({
  dir,
  run,
  repo,
  commit,
  files,
  digest,
  print,
  sleep,
  now,
  fetch = globalThis.fetch,
  npmCommand = npm(),
}) {
  const sums = sha256(readFileSync(join(files, SUMS)));
  if (sums !== digest)
    throw new Error(
      `${SUMS} in ${files} has sha256 ${sums}, not ${digest} that the pack job gave; nothing was written`,
    );
  verify(files);
  const held = check(files);
  const { version } = held;
  const prerelease = version.includes('-');
  const notes = notesOf(dir, version);
  if (!notes) throw new Error(`${noNotes(version)}; nothing was written`);
  monotonic({ tags: remoteTags(dir, run), version, commit });
  await createTag({ dir, run, repo, version, commit, print, sleep });

  const shown = async view => {
    const start = now();
    while (!(await view())) {
      if (now() - start >= LIMIT) return false;
      await sleep(POLL);
    }
    return true;
  };

  const [core] = PACKAGES;
  for (const name of PACKAGES) {
    const file = held.files[name];
    const spec = `${name}@${version}`;
    const ours = integrity(readFileSync(join(files, file)));
    const view = () => {
      const shown = published({ run, npmCommand, cwd: files, name, version });
      if (shown && shown !== ours)
        throw new Error(`npm has ${spec} with another integrity (${shown}), not that of ${file} (${ours})`);
      return shown || null;
    };
    let problems = null;
    const checked = async () =>
      !!view() &&
      (problems = await provenanceProblems({
        run,
        npmCommand,
        cwd: files,
        name,
        version,
        ours,
        repo,
        commit,
        fetch,
      })) !== null;
    const before = view();
    let out;
    if (!before) {
      print(`Publishing ${file} to npm.`);
      const [bin, ...prefix] = npmCommand;
      out = run(bin, [...prefix, ...publishArgs(file, prerelease)], { cwd: files, stdio: 'inherit' });
    }
    const minutes = LIMIT / 60_000;
    // npm makes an accepted version visible minutes later, and refuses a second publish of it meanwhile (E409).
    if (!(await shown(checked))) {
      if (view())
        throw new Error(
          attestationsUrl({ run, npmCommand, cwd: files, name, version })
            ? `npm shows ${spec}, and its attestations are not served after ${minutes} minutes; re-run the failed jobs once they are`
            : `npm shows ${spec}, and its provenance never appeared after ${minutes} minutes; re-run the failed jobs once npm view ${spec} dist.attestations.url shows it`,
        );
      if (out?.code !== 0)
        throw new Error(
          name === core
            ? `npm publish of ${file} failed and ${spec} is not on npm after ${minutes} minutes, so no wrapper was published; if npm accepted it, re-run the failed jobs once npm view ${spec} shows it, or else fix the cause and re-run them`
            : `npm publish of ${file} failed after ${core}@${version} went public, and ${spec} is not on npm after ${minutes} minutes; re-run the failed jobs to publish the rest`,
        );
      throw new Error(
        `npm accepted ${file}, and ${spec} is not public after ${minutes} minutes${name === core ? ', so no wrapper was published' : ''}; re-run the failed jobs once npm view ${spec} shows it`,
      );
    }
    if (problems.length)
      throw new Error(
        `npm has ${spec} with the same bytes, and it is not this run's:\n  ${problems.join('\n  ')}`,
      );
    if (before) print(`${spec} is already on npm from this commit; skipped.`);
  }

  const temp = mkdtempSync(join(tmpdir(), 'swiftplot-ci-publish-'));
  try {
    const url = await githubRelease({
      dir,
      run,
      repo,
      version,
      commit,
      prerelease,
      notes,
      files,
      listing: describe(files),
      temp,
      print,
      sleep,
    });
    print(`Released v${version} from ${commit}: ${url}`);
    return url;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const { GITHUB_REPOSITORY: repo, GITHUB_SHA: commit, PACK_DIGEST: digest } = process.env;
    if (process.argv.length !== 3 || !repo || !commit || !digest)
      throw new Error(
        'usage: PACK_DIGEST=<sha256 of SHA256SUMS> GITHUB_REPOSITORY=<owner/repo> GITHUB_SHA=<commit> node scripts/ci-publish.mjs <artifact directory>',
      );
    await publish({
      dir: fileURLToPath(new URL('..', import.meta.url)),
      run: realRun,
      repo,
      commit,
      files: resolve(process.argv[2]),
      digest,
      print: console.log,
      sleep: ms => new Promise(done => setTimeout(done, ms)),
      now: Date.now,
    });
  } catch (error) {
    console.error(`ci-publish: ${error.message}`);
    process.exitCode = 1;
  }
}
