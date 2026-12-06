import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, test } from 'node:test';
// Scripts kept outside the server find its packages, as the server lets them as it starts.
import '../src/scripting/own-packages.ts';
import * as gameUi from '../scripts/game/_ui/index.ts';
import { scene } from './support/scene.ts';

/**
 * A shard's own script read again (Reload scripts) reads the helpers beside it
 * again too, so that a package uploaded whole, its helpers changed, is seen as
 * it now is; while the game's own helpers, which keep the window library's
 * registries, stay the one copy whoever imports them.
 */

const DIR = await mkdtemp(join(tmpdir(), 'uojs-fresh-helpers-'));
after(() => rm(DIR, { recursive: true, force: true }));
const GAME_UI = relative(
  DIR,
  fileURLToPath(new URL('../scripts/game/_ui/index.ts', import.meta.url)),
).replaceAll('\\', '/');

const write = (name: string, text: string) => writeFile(join(DIR, name), text);

describe("a shard's own helpers", () => {
  test('are read again with the script that imports them; the game’s are not', async () => {
    await write('_helper.ts', 'export const VALUE = 1;\n');
    await write(
      'fresh.ts',
      [
        "import { system } from '@uojs/server/scripting';",
        "import { VALUE } from './_helper.ts';",
        `import * as ui from '${GAME_UI.startsWith('.') ? GAME_UI : `./${GAME_UI}`}';`,
        "export default system('freshcheck', ({ provide }) => provide('freshcheck', { value: () => VALUE, ui }));",
        '',
      ].join('\n'),
    );
    const s = scene();
    await s.scripts.load(DIR);
    const service = () =>
      s.world.services.get('freshcheck') as unknown as { value(): number; ui: typeof gameUi };
    assert.deepEqual(s.scripts.errors, []);
    assert.equal(service().value(), 1);
    assert.equal(
      service().ui.windowKind,
      gameUi.windowKind,
      "the game's window library is the one copy",
    );

    await write('_helper.ts', 'export const VALUE = 2;\n');
    await s.scripts.load(DIR);
    assert.deepEqual(s.scripts.errors, []);
    assert.equal(service().value(), 2, 'the changed helper is seen');
    assert.equal(
      service().ui.windowKind,
      gameUi.windowKind,
      'and the window library is still the one copy',
    );
  });

  test('are read as they are now by a server started again within the process', async () => {
    // The server's restart in its own process makes its scripts' runtime afresh: its readings must
    // not be numbered as the first one's were, or Node hands back what it read then.
    const dir = join(DIR, 'again');
    await mkdir(dir, { recursive: true });
    const put = (n: number) =>
      writeFile(
        join(dir, 'again.ts'),
        [
          "import { system } from '@uojs/server/scripting';",
          `export default system('againcheck', ({ provide }) => provide('againcheck', { value: () => ${n} }));`,
          '',
        ].join('\n'),
      );
    const value = (s: ReturnType<typeof scene>) =>
      (s.world.services.get('againcheck') as unknown as { value(): number }).value();
    await put(1);
    const before = scene();
    await before.scripts.load(dir);
    assert.equal(value(before), 1);
    await put(2);
    const after = scene();
    await after.scripts.load(dir);
    assert.deepEqual(after.scripts.errors, []);
    assert.equal(value(after), 2, 'the script as it is now, not as the first server read it');
  });

  test("find every one of the server's packages, kept outside its folder, as the one copy", async () => {
    const dir = join(DIR, 'packages');
    await mkdir(dir, { recursive: true });
    const names = JSON.parse(
      await readFile(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { exports: Record<string, string> };
    const packages = Object.keys(names.exports)
      .filter((key) => key !== '.' && key !== './core')
      .map((key) => `@uojs/server/${key.slice(2)}`);
    await writeFile(
      join(dir, 'everything.ts'),
      [
        "import { system } from '@uojs/server/scripting';",
        ...packages.map((name, i) => `import * as p${i} from '${name}';`),
        `export default system('everythingcheck', ({ provide }) => provide('everythingcheck', { packages: [${packages.map((_, i) => `p${i}`).join(', ')}] }));`,
        '',
      ].join('\n'),
    );
    const s = scene();
    await s.scripts.load(dir);
    assert.deepEqual(s.scripts.errors, []);
    const found = (s.world.services.get('everythingcheck') as { packages: object[] }).packages;
    assert.equal(found.length, packages.length);
    const ui = found[packages.indexOf('@uojs/server/ui')] as typeof gameUi;
    assert.equal(ui.windowKind, gameUi.windowKind, "the game's window library is the one copy");
  });
});
