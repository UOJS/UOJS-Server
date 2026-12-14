import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

/**
 * Each page of the admin panel has a Help button that opens where the Guidebook explains it
 * (HELP_PAGES in web/app.js). Every page has one, and each points at a Guidebook page and heading
 * that are there.
 */
const source = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const guidebook = new URL('../../guidebook/', import.meta.url);

const helpBlock = /const HELP_PAGES = \{([\s\S]*?)\n\};/.exec(source)?.[1] ?? '';
const help = new Map(
  [...helpBlock.matchAll(/^\s+(\w+): '([^']+)',$/gm)].map((m) => [m[1]!, m[2]!] as const),
);

/** The panel's pages: the keys of `sections`, and those added to it after. */
const sectionNames = (): string[] => {
  const start = source.indexOf('\nconst sections = {');
  const end = source.indexOf('\n};', start);
  const inline = [...source.slice(start, end).matchAll(/^ {2}(\w+): \{/gm)].map((m) => m[1]!);
  const added = [...source.matchAll(/^sections\.(\w+) = /gm)].map((m) => m[1]!);
  return [...inline, ...added];
};

/** A heading's anchor as the Guidebook makes it (VitePress's rule, Slugger.php). */
const slug = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'<>,.?/“”‘’ ]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^(\d)/, '_$1')
    .toLowerCase();

test('every page of the panel has a Help link', () => {
  assert.ok(help.size > 0, 'HELP_PAGES was not found in web/app.js');
  const missing = sectionNames().filter((name) => !help.has(name));
  assert.deepEqual(missing, [], 'pages with no Help link');
});

// The Guidebook is not shipped with the server: there is nothing to look in without it.
const noGuidebook = !existsSync(guidebook) && 'the Guidebook is not here';

test(
  'each Help link points at a Guidebook page and heading that are there',
  { skip: noGuidebook },
  () => {
    for (const [name, target] of help) {
      const [page, anchor] = target.split('#');
      const file = new URL(`${page}.md`, guidebook);
      assert.ok(existsSync(file), `${name}: guidebook/${page}.md is not there`);
      if (!anchor) continue;
      const anchors = readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => /^#{1,6} /.test(line))
        .map((line) =>
          slug(
            line
              .replace(/^#+ /, '')
              .replace(/<[^>]*>/g, '')
              .trim(),
          ),
        );
      assert.ok(
        anchors.includes(anchor),
        `${name}: guidebook/${page}.md has no heading #${anchor}`,
      );
    }
  },
);
