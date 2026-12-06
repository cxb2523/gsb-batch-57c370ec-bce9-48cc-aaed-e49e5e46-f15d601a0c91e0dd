import { appendFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { noNotes, notesOf } from './changelog.mjs';
import { describe, PACKAGES, sha256, smoke, SUMS } from './check-tarballs.mjs';
import { integrity, npm, published } from './npm-publish.mjs';
import { pack, pnpm } from './pack.mjs';
import { caller, remoteTags, run as realRun } from './prepare.mjs';
import { checks, overview, privateProblem, versionOf, zeroProblem } from './release.mjs';
import { monotonic } from './version.mjs';

const MAIN = 'refs/heads/main';

export async function ciPack({
  dir,
  run,
  repo,
  commit,
  confirmed,
  ref,
  out,
  npmCommand = npm(),
  pnpmCommand = pnpm(),
}) {
  if (ref !== MAIN) throw new Error(`release.yml ran on ${ref}, not ${MAIN}: dispatch it on main`);
  if (confirmed !== commit)
    throw new Error(
      `pnpm release confirmed ${confirmed || 'no commit'}, and this run is on ${commit}: main moved after the confirmation, so run pnpm release again`,
    );
  const version = versionOf(dir);
  for (const problem of [zeroProblem(version), privateProblem(dir, commit)])
    if (problem) throw new Error(problem);
  const notes = notesOf(dir, version);
  if (!notes) throw new Error(noNotes(version));
  monotonic({ tags: remoteTags(dir, run), version, commit });
  const call = caller(run, dir);
  const api = path => JSON.parse(call('gh', ['api', '--hostname', 'github.com', `repos/${repo}/${path}`]));
  try {
    await checks({ api, commit, wait: false });
  } catch (error) {
    if (!error.runState) throw error;
    throw new Error(
      `${error.message}; nothing was packed. Dispatch again once that run has passed, or fix main and release the fixed commit`,
    );
  }

  pack({ source: dir, out, run, pnpmCommand });
  const held = smoke({ dir: out, source: dir, run });
  if (held.version !== version) throw new Error(`the tarballs are ${held.version}, not ${version}`);
  for (const name of PACKAGES) {
    const file = held.files[name];
    const ours = integrity(readFileSync(join(out, file)));
    const there = published({ run, npmCommand, cwd: out, name, version });
    if (there && there !== ours)
      throw new Error(
        `npm has ${name}@${version} with another integrity (${there}), not that of ${file} (${ours}). If an earlier attempt of this run published it, re-run only its failed jobs; otherwise ${version} is spent, so release the next version`,
      );
  }
  const prerelease = version.includes('-');
  const summary = overview({ repo, tag: `v${version}`, commit, prerelease, listing: describe(out), notes });
  return { version, digest: sha256(readFileSync(join(out, SUMS))), summary };
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const args = process.argv.slice(2);
    const {
      GITHUB_REPOSITORY: repo,
      GITHUB_SHA: commit,
      GITHUB_REF: ref,
      RELEASE_COMMIT: confirmed,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: stepSummary,
    } = process.env;
    if (args.length !== 1 || !repo || !commit || !ref)
      throw new Error(
        'usage: RELEASE_COMMIT=<confirmed commit> GITHUB_REPOSITORY=<owner/repo> GITHUB_SHA=<commit> GITHUB_REF=<ref> node scripts/ci-pack.mjs <tarball directory>',
      );
    const { digest, summary } = await ciPack({
      dir: fileURLToPath(new URL('..', import.meta.url)),
      run: realRun,
      repo,
      commit,
      confirmed,
      ref,
      out: resolve(args[0]),
    });
    const text = summary.join('\n');
    console.log(text);
    if (stepSummary) appendFileSync(stepSummary, `\`\`\`\n${text}\n\`\`\`\n`);
    if (output) appendFileSync(output, `digest=${digest}\n`);
  } catch (error) {
    console.error(`ci-pack: ${error.message}`);
    process.exitCode = 1;
  }
}
