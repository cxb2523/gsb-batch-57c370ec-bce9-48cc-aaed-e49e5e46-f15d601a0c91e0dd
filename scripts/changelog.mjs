import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const isHeading = (line, name) => line === `## ${name}` || line.startsWith(`## ${name} - `);

function range(lines, start) {
  const next = lines.findIndex((line, i) => i > start && line.startsWith('## '));
  return { start, end: next < 0 ? lines.length : next };
}

function find(lines, name) {
  const start = lines.findIndex(line => isHeading(line.trimEnd(), name));
  return start < 0 ? null : range(lines, start);
}

export function section(text, name) {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const found = find(lines, name);
  return (
    found &&
    lines
      .slice(found.start + 1, found.end)
      .join('\n')
      .trim()
  );
}

export function promote(text, version, date) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const unreleased = find(lines, 'Unreleased');
  if (!unreleased) throw new Error('CHANGELOG.md has no "## Unreleased" section');
  if (find(lines, version)) throw new Error(`CHANGELOG.md already has a section for ${version}`);
  const body = ({ start, end }) =>
    lines
      .slice(start + 1, end)
      .join('\n')
      .trim();
  const candidates = version.includes('-')
    ? []
    : lines.flatMap((line, start) => (line.startsWith(`## ${version}-`) ? [range(lines, start)] : []));
  const bodies = [unreleased, ...candidates].map(body);
  const split = bodies.map(text => {
    const at = text.search(/^### /m);
    return at < 0 ? [text, ''] : [text.slice(0, at).trim(), text.slice(at)];
  });
  // Loose entries go before the first subheading, or they would read as part of the subsection above them.
  const entries = [...split.map(([loose]) => loose), ...split.map(([, sub]) => sub)]
    .filter(Boolean)
    .join('\n\n');
  if (!entries) throw new Error('"## Unreleased" in CHANGELOG.md is empty');
  const out = [
    ...lines.slice(0, unreleased.start),
    '## Unreleased',
    '',
    `## ${version} - ${date}`,
    '',
    entries,
    '',
    ...lines
      .slice(unreleased.end)
      .filter((_, i) => !candidates.some(c => i + unreleased.end >= c.start && i + unreleased.end < c.end)),
  ];
  return out.join('\n').trimEnd().replaceAll('\n', eol) + eol;
}

export function notesOf(source, version) {
  const changelog = join(source, 'CHANGELOG.md');
  return existsSync(changelog) ? (section(readFileSync(changelog, 'utf8'), version) ?? '') : '';
}

export const noNotes = version =>
  `CHANGELOG.md has no entries for ${version}; add them under "## ${version}" on main (pnpm release:prepare moves Unreleased there)`;
