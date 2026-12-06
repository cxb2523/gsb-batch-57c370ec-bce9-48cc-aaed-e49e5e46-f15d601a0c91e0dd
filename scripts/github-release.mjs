import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { caller, remoteTags } from './prepare.mjs';

function findRelease({ call, repo, tag }) {
  const found = call('gh', [
    'api',
    '--hostname',
    'github.com',
    '--paginate',
    '--jq',
    `.[] | select(.tag_name == ${JSON.stringify(tag)})`,
    `repos/${repo}/releases?per_page=100`,
  ])
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line));
  if (found.length > 1) throw new Error(`${found.length} releases on GitHub have the tag ${tag}`);
  return found[0];
}

const PAUSE = 5_000;
const TRIES = 12;

// GitHub's API can lag a moment behind a write it has just accepted.
async function settled(look, done, sleep) {
  for (let tries = 1; ; tries++) {
    const value = look();
    if (done(value) || tries === TRIES) return value;
    await sleep(PAUSE);
  }
}

const matches = (asset, file) =>
  asset.state === 'uploaded' &&
  Number.isSafeInteger(asset.size) &&
  asset.size === file.size &&
  asset.digest === `sha256:${file.sha256}`;

function differences(release, listing) {
  const problems = [];
  for (const asset of release.assets) {
    const file = listing.find(f => f.name === asset.name);
    if (!file) problems.push(`${JSON.stringify(asset.name)} is not expected`);
    else if (!matches(asset, file))
      problems.push(`${file.name} is not the expected ${file.size} bytes with sha256 ${file.sha256}`);
  }
  for (const file of listing)
    if (!release.assets.some(asset => asset.name === file.name)) problems.push(`${file.name} is missing`);
  return problems;
}

function draftProblem(release, listing, tag) {
  const unexpected = release.assets.filter(asset => !listing.some(f => f.name === asset.name));
  if (unexpected.length)
    return `the draft release ${tag} has assets that are not expected: ${unexpected.map(a => JSON.stringify(a.name)).join(', ')}; delete them on GitHub and use "Re-run failed jobs"; the Release was not published`;
}

function publishedProblem({ release, listing, prerelease, tag, at, commit }) {
  const problems = differences(release, listing);
  if (release.prerelease !== prerelease)
    problems.push(prerelease ? 'it is not marked as a pre-release' : 'it is marked as a pre-release');
  if (at !== commit) problems.push(`the tag ${tag} is on ${at ?? 'no commit'}, not ${commit}`);
  if (problems.length)
    return `the published release ${tag} is not the one confirmed, and this command never changes it:\n  ${problems.join('\n  ')}`;
}

export async function createTag({ dir, run, repo, version, commit, print, sleep }) {
  const tag = `v${version}`;
  const tagged = remoteTags(dir, run).get(version);
  if (tagged === commit) return;
  if (tagged) throw new Error(`the tag ${tag} on origin is on ${tagged}, not ${commit}; nothing was written`);
  print(`Creating the tag ${tag} on ${commit} on origin.`);
  const out = run(
    'gh',
    [
      'api',
      '--hostname',
      'github.com',
      '--method',
      'POST',
      '-f',
      `ref=refs/tags/${tag}`,
      '-f',
      `sha=${commit}`,
      `repos/${repo}/git/refs`,
    ],
    { cwd: dir },
  );
  if (out.code !== 0)
    throw new Error(`creating the tag ${tag} on ${commit} on GitHub failed; run again to continue`);
  const at = await settled(
    () => remoteTags(dir, run).get(version),
    at => at === commit,
    sleep,
  );
  if (at !== commit) throw new Error(`origin does not show the tag ${tag} on ${commit} after creating it`);
}

export async function githubRelease({
  dir,
  run,
  repo,
  version,
  commit,
  prerelease,
  notes,
  files,
  listing,
  temp,
  print,
  sleep,
}) {
  const call = caller(run, dir);
  const target = `github.com/${repo}`;
  const tag = `v${version}`;
  const tagAt = () => remoteTags(dir, run).get(version);
  const find = () => findRelease({ call, repo, tag });

  let release = find();

  const notesFile = join(temp, 'notes.md');
  writeFileSync(notesFile, notes);

  await createTag({ dir, run, repo, version, commit, print, sleep });

  if (!release) {
    print(`Creating the draft GitHub Release ${tag}.`);
    call('gh', [
      'release',
      'create',
      tag,
      '--repo',
      target,
      '--draft',
      '--verify-tag',
      '--title',
      tag,
      '--notes-file',
      notesFile,
      ...(prerelease ? ['--prerelease'] : []),
    ]);
    release = await settled(find, r => r?.draft, sleep);
    if (!release?.draft) throw new Error(`GitHub does not show the draft release ${tag} just created`);
  }

  if (release.draft) {
    const unexpected = draftProblem(release, listing, tag);
    if (unexpected) throw new Error(unexpected);
    const stillDraft = async () => (release = await settled(find, Boolean, sleep))?.draft;
    for (const file of listing) {
      if (!(await stillDraft())) break;
      const asset = release.assets.find(a => a.name === file.name);
      if (asset && matches(asset, file)) continue;
      if (asset) {
        print(`Deleting ${file.name} from the draft: it is not the expected file.`);
        call('gh', ['release', 'delete-asset', tag, file.name, '--repo', target, '--yes']);
        const listed = r => r.assets.some(a => a.name === file.name);
        release = await settled(find, r => r && (!r.draft || !listed(r)), sleep);
        if (!release?.draft) break;
        if (listed(release))
          throw new Error(
            `GitHub still lists ${file.name} in the draft release ${tag} after deleting it; use "Re-run failed jobs"; the Release was not published`,
          );
      }
      print(`Uploading ${file.name}.`);
      // gh release upload reads "#" in a file argument as the start of a label, so pass the bare name.
      call('gh', ['release', 'upload', tag, file.name, '--repo', target], files);
    }
    release = await settled(find, r => r && (!r.draft || !differences(r, listing).length), sleep);
    if (!release) throw new Error(`the draft release ${tag} was not published: it is gone`);
  }

  if (release.draft) {
    const problems = differences(release, listing);
    const at = tagAt();
    if (at !== commit) problems.push(`the tag ${tag} is on ${at ?? 'no commit'}, not ${commit}`);
    if (problems.length)
      throw new Error(`the draft release ${tag} was not published:\n  ${problems.join('\n  ')}`);
    print(`Publishing the GitHub Release ${tag}.`);
    call('gh', [
      'release',
      'edit',
      tag,
      '--repo',
      target,
      '--notes-file',
      notesFile,
      '--draft=false',
      `--prerelease=${prerelease}`,
    ]);
    release = await settled(find, r => r?.draft === false && r.prerelease === prerelease, sleep);
    if (release?.draft !== false) throw new Error(`GitHub does not show the release ${tag} as published`);
  }

  const problem = publishedProblem({ release, listing, prerelease, tag, at: tagAt(), commit });
  if (problem) throw new Error(problem);
  return `https://github.com/${repo}/releases/tag/${tag}`;
}
