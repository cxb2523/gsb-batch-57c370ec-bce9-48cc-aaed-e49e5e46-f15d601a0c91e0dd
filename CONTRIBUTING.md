# Contributing to swiftplot

## Reporting a bug

Open an issue with the bug form: the swiftplot version, the browser, a reproduction, what happened and what you
expected. A reproduction is the smallest page that shows the bug: a StackBlitz or CodePen link, or one HTML file, with
the data inline and nothing else from your app. Questions and ideas go to
[Discussions](https://github.com/GusevP/swiftplot/discussions).

swiftplot is before 1.0, so its API may still change between minor versions. Every change is listed in
[CHANGELOG.md](CHANGELOG.md).

## Develop

From the repository root. `build` and `typecheck` run in every package under `packages/` and in the site (`site/`), `test` there and in `tests/`, whose two private packages run the wrappers' tests on the lowest React and Vue they support, `test:import` in the packages only. GitHub runs these checks, re-measures the bundle sizes, then packs the packages and checks the tarballs, on every push to `main` and every pull request (`.github/workflows/ci.yml`, read-only):

```sh
pnpm install
pnpm --filter swiftplot exec playwright install chromium   # once, for the tests
pnpm build
pnpm test:import # imports each package's dist/ in Node, after pnpm build
pnpm test:smoke  # Playwright on the built site, after pnpm build
pnpm test        # Vitest (in a real browser for the packages), one package at a time, then node --test on scripts/
pnpm typecheck
pnpm --filter swiftplot run test   # one package
pnpm lint        # oxlint, type-aware
pnpm format      # oxfmt
pnpm format:check
pnpm size        # bundle sizes into site/scripts/size/sizes.json, after pnpm build
```

The site is the Astro project in `site/`. `pnpm --filter swiftplot-site dev` serves it while you edit; `pnpm --filter swiftplot-site build`, then `pnpm --filter swiftplot-site exec astro preview`, serves the build, with search. `pnpm test:smoke` needs that build in `site/dist` and the Chromium installed above, and starts the preview itself. The site's other commands are in [site/README.md](site/README.md).

## Releasing

Every package has the same version, and one release is one tag `vX.Y.Z`, one GitHub Release with the three tarballs and `SHA256SUMS`, and the three packages on npm with provenance. The changelog is `CHANGELOG.md`: work adds its entries under `## Unreleased`, written by hand. Two commands run on your machine, with your own `git` and `gh` logins; the build and the publish run in GitHub Actions (`.github/workflows/release.yml`):

```sh
pnpm release:prepare <version | patch | minor | major>   # one local commit: versions and changelog
pnpm release [--dry-run]                                 # checks the commit on main and starts release.yml
```

`release:prepare` needs a clean tree, a version higher than the current one and than every `v` tag on `origin`, and entries under `## Unreleased` (or, for `X.Y.Z`, in its `X.Y.Z-*` sections). It sets the version in every package, turns `## Unreleased` into `## X.Y.Z - date` and commits `release: vX.Y.Z`. For a release `X.Y.Z`, the sections of its pre-releases (`## X.Y.Z-rc.0 - date`) are folded into that section after the Unreleased entries, so `0.6.0` right after `0.6.0-rc.0` needs no new entries. It does not push or tag: get the commit onto `main` as usual and let its checks run. A version with a hyphen (`0.1.0-rc.0`) is a pre-release.

`pnpm release` takes the version from the packages and requires: `origin` is the repository in `package.json`; the version is not `0.0.0`; no package is `private` and all three hold that version; a clean tree with `HEAD` equal to `main` on `origin`; no higher version tagged, and the tag `vX.Y.Z` absent or on this commit; changelog entries for the version; the `ci.yml` push run on `main` for the commit passed, with its `check` and `pack` jobs (a pull-request run does not count; it waits up to 30 minutes for one still running); no `release.yml` run still unfinished; and the `npm` environment set up as below. It shows the commit and the notes and asks you to type the version. Only then does it dispatch `release.yml` on `main` with that commit and print the run's link. `--dry-run` shows the same, lists every reason a real run would stop, and dispatches nothing; it looks at the `ci.yml` run once.

The run's `pack` job makes the same checks again, builds and packs from the commit, checks the tarballs, and lists each file with its size and SHA-256 in its summary. Its `publish` job waits in the `npm` environment: read that list, then approve. It checks the files against what `pack` made, creates the tag on the commit, publishes `swiftplot`, `@swiftplot/react` and `@swiftplot/vue` in turn (a pre-release under the dist-tag `next`), waiting after each until npm shows it with its provenance, and makes the GitHub Release last. No npm token is stored: npm accepts the run as a trusted publisher and attaches provenance.

Two settings, made once by the owner, back this. On GitHub, the environment `npm` (Settings, Environments): you as required reviewer, "Prevent self-review" off so you can approve your own run, "Allow administrators to bypass" off, and deployment branches "Selected branches and tags" with only `main`; `pnpm release` refuses to dispatch until the environment exists with a reviewer and `main` alone. On npmjs.com, for each of `swiftplot`, `@swiftplot/react` and `@swiftplot/vue`, a trusted publisher: GitHub Actions, repository `GusevP/swiftplot`, workflow `release.yml`, environment `npm`, direct publish allowed. Create the publishers at most 2 days before the first release: one that has not published within 2 days expires and must be made again.

If `publish` fails, use "Re-run failed jobs" on the same run; never re-run `pack` once something is public. Each step checks what is done: the tag is accepted only on the run's commit, a version already on npm is skipped only with the same bytes and provenance from this workflow and commit, and a published Release is checked and never changed. A failure that needs a code change cannot be re-run, since the fix is another commit: if nothing is on npm yet, delete the tag `vX.Y.Z` on `origin` (if it was made), merge the fix and release it with the same version; once `swiftplot` is on npm that version is spent, so the fix ships as the next version.
