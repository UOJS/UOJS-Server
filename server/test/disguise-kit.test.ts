import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { formProblem } from '../scripts/game/spells/necromancy/_necro.ts';
import { scene } from './support/scene.ts';

/**
 * A thief's disguise kit (items/disguise-kit.ts, and the disguises system
 * that keeps what it does): for members of the Thieves' Guild, another name
 * and hairstyle or beard for two hours of play.
 */

const KIT = 0x0e05,
  GOLD = 0x0eed,
  HAIR = 11,
  BEARD = 16,
  SHORT_HAIR = 0x203b,
  MOHAWK = 0x2044,
  VANDYKE = 0x204d,
  DISGUISED_ICON = 0x409;
/** The window's buttons and radios, by the numbers the client is told them: Okay and Apply, then each choice in order (a man's: nine hairs, then seven beards). */
const OKAY = 1,
  APPLY = 2,
  MOHAWK_RADIO = 7,
  VANDYKE_RADIO = 10;
const SPELL = { incognito: 35, polymorph: 56 };
const MAGERY = SKILL_NAMES.indexOf('Magery');

interface Disguises {
  kind(who: Being): string | undefined;
  kitLeft(who: Being): number | undefined;
  end(who: Being): void;
}

async function world(era: EraKey = 'lbr') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const disguises = s.world.services.get('disguises') as unknown as Disguises;
  /** A thief of the guild, with short hair of a colour, and a kit in their pack. */
  const thief = (
    serial = 1,
    skills: Record<number, number> = {},
  ): { m: Mobile; kit: ItemRecord } => {
    const m = s.person(serial, `Thief${serial}`, 30, 30, skills);
    being(m).save('npcGuild', 'thief guildmaster');
    being(m).dress(SHORT_HAIR, HAIR, { hue: 1102 });
    return { m, kit: s.give(m, KIT) };
  };
  const press = (m: Mobile, button: number, switches: number[] = []): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'a window to answer');
    answerGump(m, serial, open.typeId, { button, switches, text: new Map() });
  };
  const worn = (m: Mobile, layer: number) =>
    being(m)
      .worn()
      .find((piece) => piece.layer === layer)?.thing;
  return { s, being, disguises, thief, press, worn };
}

describe('the disguise kit', () => {
  test("only a member of the Thieves' Guild may use it, from the pack", async () => {
    const { s, being, thief } = await world();
    const outsider = s.person(2, 'Outsider', 31, 30);
    s.scripts.use(outsider, s.give(outsider, KIT));
    assert.equal(s.clilocs(outsider).at(-1), 501702);
    const { m, kit } = thief();
    s.world.items.move(kit, { kind: 'world', map: 0, x: 30, y: 31, z: 0 });
    s.scripts.use(m, kit);
    assert.equal(s.clilocs(m).at(-1), 1042001, 'That must be in your pack for you to use it.');
    // Under Incognito, no.
    const { m: other, kit: theirs } = thief(3, { [MAGERY]: 100 });
    s.cast(other, SPELL.incognito);
    s.scripts.use(other, theirs);
    assert.equal(s.clilocs(other).at(-1), 501704);
    void being;
  });

  test('a hairstyle and a beard applied: another name, for two hours of play, and back again after', async () => {
    const { s, being, disguises, thief, press, worn } = await world();
    const { m, kit } = thief();
    s.scripts.use(m, kit);
    press(m, APPLY, [MOHAWK_RADIO]);
    assert.equal(disguises.kind(being(m)), 'kit');
    assert.notEqual(being(m).name, 'Thief1', 'another name');
    assert.equal(worn(m, HAIR)?.graphic, MOHAWK);
    assert.equal(worn(m, HAIR)?.hue, 0);
    assert.ok(m.gumps.size > 0, 'the window again, for the beard');
    press(m, APPLY, [VANDYKE_RADIO]);
    assert.equal(worn(m, BEARD)?.graphic, VANDYKE);
    press(m, OKAY);
    assert.equal(s.clilocs(m).at(-1), 501706, 'Disguises wear off after 2 hours.');
    assert.equal(disguises.kitLeft(being(m)), 7200);
    // Spells of disguise and shape are refused while it lasts.
    assert.deepEqual(s.cast(m, SPELL.incognito), ["You can't do that while disguised."]);
    assert.deepEqual(s.cast(m, SPELL.polymorph), ['You cannot polymorph while disguised.']);
    assert.equal(
      formProblem(being(m)),
      "You can't do that while disguised.",
      "a necromancer's form",
    );

    // Its time runs only in the game: an hour in, then away for three, and it has an hour left.
    s.clock.advance(3600_000);
    s.world.remove(m);
    s.world.events.emit('player.leave', { serial: 1, name: 'Thief1' });
    s.clock.advance(3 * 3600_000);
    // (Less the few seconds the two spells took.)
    const left = (s.world.characters.get(1)?.props?.['disguiseKit'] as { left: number } | undefined)
      ?.left;
    assert.ok(left !== undefined && left > 3580 && left <= 3600, `an hour left (${left})`);
    s.world.add(m);
    s.world.events.emit('player.enter', { serial: 1, name: 'Thief1' });
    assert.equal(disguises.kind(being(m)), 'kit', 'back with them');
    assert.notEqual(being(m).name, 'Thief1');
    s.clock.advance(3601_000);
    assert.equal(disguises.kind(being(m)), undefined, 'worn off');
    assert.equal(being(m).name, 'Thief1');
    assert.deepEqual([worn(m, HAIR)?.graphic, worn(m, HAIR)?.hue], [SHORT_HAIR, 1102]);
    assert.equal(worn(m, BEARD), undefined, 'no beard, as before');
    assert.equal(being(m).saved['disguiseKit'], undefined);
    assert.equal(s.told(m).at(-1), 'Your disguise wears off.');
    const ended = s.world.events.since(0).filter((e) => e.type.startsWith('disguises.'));
    assert.deepEqual(
      ended.map((e) => e.type),
      ['disguises.kit', 'disguises.kit', 'disguises.ended'],
    );
  });

  test('death ends it, giving back the hair', async () => {
    const { s, being, disguises, thief, press, worn } = await world();
    const { m, kit } = thief();
    s.scripts.use(m, kit);
    press(m, APPLY, [MOHAWK_RADIO]);
    s.combat.kill(m);
    assert.equal(disguises.kind(being(m)), undefined);
    assert.equal(worn(m, HAIR)?.graphic, SHORT_HAIR);
  });

  test("from Mondain's Legacy on it has its icon, Disguised, counting down", async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, being, thief, press, disguises } = await world(era);
      const { m, kit } = thief();
      s.scripts.use(m, kit);
      press(m, APPLY, [MOHAWK_RADIO]);
      const icon = being(m).buffs.find((b) => b.icon === DISGUISED_ICON);
      if (era === 'se') assert.equal(icon, undefined);
      else
        assert.deepEqual([icon?.title, icon?.secondary, icon?.seconds], [1075821, 1075820, 7200]);
      // Staff end it, and the icon goes.
      disguises.end(being(m));
      assert.equal(
        being(m).buffs.some((b) => b.icon === DISGUISED_ICON),
        false,
      );
    }
  });

  test('a thief guildmaster sells one to the guild for seven hundred gold', async () => {
    const { s, being, thief } = await world();
    const master = s.scripts.engine.makeCreature(
      'thiefguildmaster',
      { map: 0, x: 31, y: 30, z: 0 },
      0,
    );
    assert.ok(master);
    const outsider = s.person(2, 'Outsider', 30, 31);
    s.say(outsider, 'disguise');
    assert.equal(s.clilocs(outsider).at(-1), 501838, "I don't know what you're talking about.");
    const { m } = thief();
    s.say(m, 'disguise');
    assert.equal(s.clilocs(m).at(-1), 501839, 'That particular item costs 700 gold pieces.');
    const gold = s.give(m, GOLD, 700);
    const kits = (): number =>
      being(m)
        .pack!.contents()
        .filter((thing) => thing.graphic === KIT).length;
    const before = kits();
    lift(s.world, m, gold.serial, 700);
    drop(s.world, m, gold.serial, 0, 0, 0, master.serial);
    assert.equal(kits(), before + 1, 'a kit in the pack');
    assert.equal(s.world.items.get(gold.serial), undefined, 'the gold taken');
  });
});
