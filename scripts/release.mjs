import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { noNotes, notesOf } from './changelog.mjs';
import { caller, remoteTags, run as realRun } from './prepare.mjs';
import { manifests, monotonic, shared } from './version.mjs';

const POLL = 20_000;
const NO_RUN = 5 * 60_000;
const LIMIT = 30 * 60_000;
const JOBS = ['check', 'pack'];
const RELEASE = 'release.yml';
const GITHUB =
  /^(?:git\+)?(?:https:\/\/(?:[^@/]+@)?github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i;

const shown = url => {
  const repo = GITHUB.exec(url)?.[1];
  return repo ? `github.com/${repo}` : 'a URL that names no GitHub repository';
};

export function versionOf(dir) {
  try {
    return shared(dir);
  } catch (error) {
    throw new Error(`${error.message}; give them one version with pnpm release:prepare on main`);
  }
}

export const zeroProblem = version =>
  version === '0.0.0' ? '0.0.0 is never released: set the version with pnpm release:prepare' : undefined;

export function privateProblem(source, commit) {
  const held = manifests(source)
    .map(path => JSON.parse(readFileSync(path, 'utf8')))
    .filter(pkg => pkg.private)
    .map(pkg => pkg.name);
  if (held.length)
    return `npm refuses private packages: ${held.join(', ')} ${held.length > 1 ? 'are' : 'is'} "private" at ${commit}, so npm is blocked; remove "private" from them on main`;
}

export function overview({ repo, tag, commit, prerelease, listing, notes }) {
  return [
    `Release ${tag} of ${repo}`,
    `  commit:      ${commit}`,
    `  pre-release: ${prerelease ? 'yes' : 'no'}`,
    ...(listing
      ? ['  files:', ...listing.map(f => `    ${f.name}  ${f.size} bytes  sha256 ${f.sha256}`)]
      : []),
    '  notes:',
    (notes || '(none)').replace(/^/gm, '    '),
  ];
}

const runProblem = message => Object.assign(new Error(message), { runState: true });

export async function checks({ api, commit, sleep, now = Date.now, print = () => {}, wait = true }) {
  const start = now();
  for (;;) {
    const { workflow_runs: runs } = api(
      `actions/workflows/ci.yml/runs?head_sha=${commit}&branch=main&event=push`,
    );
    const [latest] = runs
      .filter(run => run.head_sha === commit && run.event === 'push' && run.head_branch === 'main')
      .sort((a, b) => b.id - a.id);
    if (latest?.status === 'completed') {
      if (!Number.isSafeInteger(latest.id) || !Number.isSafeInteger(latest.run_attempt))
        throw new Error(`GitHub returned the run ${latest.id}, attempt ${latest.run_attempt}, for ${commit}`);
      const { jobs } = api(`actions/runs/${latest.id}/jobs?filter=latest`);
      const problems = latest.conclusion === 'success' ? [] : [`it concluded ${latest.conclusion}`];
      for (const name of JOBS) {
        const job = jobs.find(j => j.name === name);
        if (job?.conclusion !== 'success')
          problems.push(`its ${name} job is ${job ? (job.conclusion ?? job.status) : 'missing'}`);
      }
      if (problems.length)
        throw runProblem(
          `the ci.yml push run on main for ${commit} (${latest.html_url}, attempt ${latest.run_attempt}) did not pass: ${problems.join('; ')}`,
        );
      return latest;
    }
    const what = latest
      ? `the ci.yml push run on main for ${commit} (${latest.html_url}) is ${latest.status}`
      : `there is no ci.yml push run on main for ${commit}`;
    const waited = now() - start;
    if (!wait || waited >= (latest ? LIMIT : NO_RUN))
      throw runProblem(wait ? `${what} after ${Math.round(waited / 60_000)} minutes` : what);
    print(`Waiting: ${what}.`);
    await sleep(POLL);
  }
}

const PAGE = 100;

function busyRun(api) {
  for (let page = 1; ; page++) {
    const { workflow_runs: runs } = api(`actions/workflows/${RELEASE}/runs?per_page=${PAGE}&page=${page}`);
    const busy = runs.find(r => r.status !== 'completed');
    if (busy || runs.length < PAGE) return busy;
  }
}

const SETUP = "set it up as CONTRIBUTING.md's Releasing section says";

function environmentProblems(api) {
  let env;
  try {
    env = api('environments/npm');
  } catch (error) {
    if (!/HTTP 404/.test(error.message)) throw error;
    return [
      `the npm environment does not exist, so GitHub would make it unprotected and publish unapproved; ${SETUP}`,
    ];
  }
  const problems = [];
  if (!env.protection_rules?.some(rule => rule.type === 'required_reviewers' && rule.reviewers?.length))
    problems.push(`the npm environment has no required reviewer, so publish would run unapproved; ${SETUP}`);
  const policy = env.deployment_branch_policy;
  const branches =
    policy?.custom_branch_policies && !policy.protected_branches
      ? api('environments/npm/deployment-branch-policies').branch_policies
      : undefined;
  if (!(branches?.length === 1 && branches[0].name === 'main' && (branches[0].type ?? 'branch') === 'branch'))
    problems.push(`the npm environment does not allow main only as its deployment branch; ${SETUP}`);
  return problems;
}

const busyProblem = busy =>
  `the release run ${busy.html_url} is ${busy.status}: approve or reject its npm environment, or cancel it, before dispatching another`;

export async function release({ dir, run, dryRun = false, ask, print = console.log, sleep, now = Date.now }) {
  const call = caller(run, dir);
  const git = (...args) => call('git', args);

  const repo = GITHUB.exec(
    JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).repository?.url ?? '',
  )?.[1];
  if (!repo) throw new Error('the root package.json names no GitHub repository');
  const isRepo = url => GITHUB.exec(url)?.[1].toLowerCase() === repo.toLowerCase();
  const origin = git('remote', 'get-url', 'origin').trim();
  if (!isRepo(origin)) throw new Error(`origin is ${shown(origin)}, not github.com/${repo}`);
  for (const push of git('remote', 'get-url', '--push', '--all', 'origin').split('\n').filter(Boolean))
    if (!isRepo(push.trim()))
      throw new Error(`origin pushes to ${shown(push.trim())}, not github.com/${repo}`);
  const api = path => JSON.parse(call('gh', ['api', '--hostname', 'github.com', `repos/${repo}/${path}`]));

  const reasons = [];
  const stop = reason => {
    if (!dryRun) throw new Error(reason);
    reasons.push(reason);
  };

  const commit = git('rev-parse', 'HEAD').trim();
  const version = versionOf(dir);
  const tag = `v${version}`;
  for (const problem of [zeroProblem(version), privateProblem(dir, commit)]) if (problem) stop(problem);
  try {
    monotonic({ tags: remoteTags(dir, run), version, commit });
  } catch (error) {
    stop(error.message);
  }
  if (git('status', '--porcelain', '--untracked-files=normal').trim()) stop('the working tree is not clean');
  const main = git('ls-remote', 'origin', 'refs/heads/main').split('\t')[0].trim();
  if (main !== commit)
    stop(`HEAD ${commit} is not origin/main (${main || 'missing'}): the commit is not on main`);
  const notes = notesOf(dir, version);
  if (!notes) stop(noNotes(version));
  try {
    await checks({ api, commit, sleep, now, print, wait: !dryRun });
  } catch (error) {
    if (!error.runState) throw error;
    stop(`${error.message}: no successful workflow run`);
  }
  const busy = busyRun(api);
  if (busy) stop(busyProblem(busy));
  for (const problem of environmentProblems(api)) stop(problem);

  const prerelease = version.includes('-');
  for (const line of overview({ repo, tag, commit, prerelease, notes })) print(line);
  const result = { version, tag, commit, notes, prerelease };
  if (dryRun) {
    print('Dry run: nothing was dispatched.');
    if (reasons.length) {
      print('A real run would stop here:');
      for (const reason of reasons) print(`  - ${reason}`);
    }
    return { ...result, reasons };
  }
  const answer = await ask(`Type ${version} to release it, anything else stops: `);
  if (answer !== version) throw new Error('not confirmed; nothing was dispatched');
  const started = busyRun(api);
  if (started) throw new Error(`${busyProblem(started)}; nothing was dispatched`);
  const sent = call('gh', [
    'api',
    '--hostname',
    'github.com',
    '--method',
    'POST',
    '-f',
    'ref=main',
    '-f',
    `inputs[commit]=${commit}`,
    '-F',
    'return_run_details=true',
    `repos/${repo}/actions/workflows/${RELEASE}/dispatches`,
  ]).trim();
  // GitHub answered 204 with no body before it returned the run; the runs page is the fallback.
  const url =
    (sent && JSON.parse(sent).html_url) || `https://github.com/${repo}/actions/workflows/${RELEASE}`;
  print(`Dispatched ${RELEASE} on main for ${commit}: ${url}`);
  print(
    "Next: when its pack job has passed, read the files in that job's summary, and approve the npm environment after checking the files.",
  );
  return { ...result, url };
}

function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.on('close', () => resolve(null));
    rl.question(question, answer => {
      resolve(answer);
      rl.close();
    });
  });
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => arg !== '--dry-run')) throw new Error('usage: pnpm release [--dry-run]');
    await release({
      dir: fileURLToPath(new URL('..', import.meta.url)),
      run: realRun,
      dryRun: args.includes('--dry-run'),
      ask,
      sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
    });
  } catch (error) {
    console.error(`release: ${error.message}`);
    process.exitCode = 1;
  }
}
