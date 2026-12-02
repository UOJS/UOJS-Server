import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { describe, test } from 'node:test';
import type { Being, Creature, EraKey, Thing } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';

/**
 * The townsfolk and shopkeepers, looked over: what their shops hold, who the
 * healers raise, what the guildmasters and a few givers are called and wear.
 */

type Scene = ReturnType<typeof scene>;

async function world(era?: EraKey) {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}
const spawn = (s: Scene, kind: string, x: number, y: number): Creature => {
  const made = s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
  assert.ok(made, `a ${kind}`);
  return made;
};
const being = (s: Scene, mobile: Mobile): Being => s.scripts.being(mobile);
const worn = (who: Being, layer: number) =>
  who.worn().find((piece) => piece.layer === layer)?.thing;

/** The kinds the people's folders name, a file each: those that there are in a world. */
const peopleKinds = (s: Scene): string[] =>
  ['townsfolk', 'shopkeepers']
    .flatMap((folder) => readdirSync(new URL(`../scripts/game/people/${folder}/`, import.meta.url)))
    .filter((file) => !file.startsWith('_'))
    .map((file) => file.replace(/\.ts$/, '').replaceAll('-', ''))
    .filter((kind) => s.world.content.creatures[kind]?.vendor);

/** The graphics several potions share: a ware of one of them must be named, or it is no potion at all. */
const POTION_BOTTLES = [0x0f06, 0x0f07, 0x0f08, 0x0f09, 0x0f0a, 0x0f0b, 0x0f0c, 0x0f0d];

describe("the people's shops", () => {
  for (const era of ['uor', 'ej'] as const)
    test(`no shop of ${era} lists a ware twice, pays more for a thing than it asks, or sells a potion by its bottle alone`, async () => {
      const s = await world(era);
      const kinds = peopleKinds(s);
      assert.ok(kinds.length > 60, `${kinds.length} shops`);
      for (const kind of kinds) {
        const shop = s.world.content.creatures[kind]!.vendor!;
        const seen = new Set<string>();
        const asked = new Map<string | number, number>();
        for (const ware of shop.sells) {
          const key = `${ware.item}:${ware.hue ?? 0}:${ware.map ?? ''}:${ware.notOn ?? ''}:${ware.since ?? ''}:${ware.until ?? ''}`;
          assert.ok(!seen.has(key), `${kind} lists ${String(ware.item)} twice`);
          seen.add(key);
          assert.ok(
            ware.buys === undefined || ware.buys <= ware.price,
            `${kind} pays ${ware.buys} for ${String(ware.item)} and asks ${ware.price}`,
          );
          assert.ok(
            typeof ware.item !== 'number' || !POTION_BOTTLES.includes(ware.item),
            `${kind} sells a potion by its bottle, 0x${Number(ware.item).toString(16)}`,
          );
          asked.set(ware.item, Math.min(asked.get(ware.item) ?? Infinity, ware.price));
        }
        for (const line of shop.alsoBuysGraphics ?? []) {
          const price = asked.get(line.graphic);
          assert.ok(
            price === undefined || line.price <= price,
            `${kind} pays ${line.price} for 0x${line.graphic.toString(16)} and asks ${price}`,
          );
        }
      }
    });

  test('a potion bought of an evil healer is the potion; a mystic sells the mysticism book itself', async () => {
    const s = await world('sa');
    const wares = (kind: string) => s.world.content.creatures[kind]!.vendor!.sells;
    assert.ok(wares('evilhealer').some((ware) => ware.item === 'lesser heal potion'));
    assert.ok(wares('holymage').some((ware) => ware.item === 'refresh potion'));
    assert.ok(wares('mystic').some((ware) => ware.item === 'mysticism book'));
    const named = s.scripts.named('lesser heal potion');
    assert.equal(named?.kind, 'lesser heal potion', 'a kind of its own, not its bottle');
    assert.equal(s.scripts.named('mysticism book')?.kind, 'mysticism book');
  });

  test('before Stygian Abyss there is no mystic', async () => {
    const s = await world('ml');
    assert.equal(s.world.content.creatures['mystic'], undefined);
  });

  test('the pewter bowls are each their own; helms are sold facing the way that is armour', async () => {
    const s = await world();
    const keeper = s.world.content.creatures['innkeeper']!.vendor!.sells.map((ware) => ware.item);
    for (const bowl of [0x15ff, 0x1600, 0x1601, 0x1602]) assert.ok(keeper.includes(bowl));
    assert.ok(!keeper.includes(0x15fe), 'no bowl of carrots sold as corn');
    for (const kind of ['armorer', 'ironworker', 'blacksmithguildmaster', 'neil'])
      for (const ware of s.world.content.creatures[kind]!.vendor!.sells)
        if (typeof ware.item === 'number' && ware.item >= 0x1408 && ware.item <= 0x1419)
          assert.ok(
            s.world.content.armor.get(ware.item) !== undefined,
            `${kind}'s 0x${ware.item.toString(16)} is armour`,
          );
  });

  test("on Tokuno the armourer's leather do, studded do and studded suneate are the armour of those names", async () => {
    const s = await world('se');
    const wares = s.world.content.creatures['armorer']!.vendor!.sells.filter(
      (ware) => ware.map === 4,
    );
    assert.ok(wares.length > 10);
    for (const ware of wares)
      assert.ok(
        typeof ware.item === 'number' && s.world.content.armor.get(ware.item) !== undefined,
        `0x${Number(ware.item).toString(16)} is armour`,
      );
  });

  test('a ranger and a vet sell animals; an alchemist hair dye', async () => {
    const s = await world();
    const sells = (kind: string) =>
      s.world.content.creatures[kind]!.vendor!.sells.map((ware) => ware.item);
    for (const animal of ['cat', 'dog', 'pack llama', 'pack horse']) {
      assert.ok(sells('ranger').includes(animal), `a ranger's ${animal}`);
      assert.ok(sells('veterinarian').includes(animal), `a vet's ${animal}`);
    }
    assert.ok(sells('alchemist').includes(0x0eff));
    // What a bard, a hair stylist, a real estate broker and the keepers of inns and taverns have on their shelves.
    assert.ok(sells('bard').includes(0x0eb3), 'a lute');
    assert.ok(sells('hairstylist').includes(0x0eff), 'hair dye');
    assert.ok(sells('realestatebroker').includes(0x0e34), 'blank scrolls');
    for (const keeper of ['innkeeper', 'tavernkeeper', 'barkeeper']) {
      assert.ok(sells(keeper).includes('chessboard'), `${keeper}'s chessboard`);
      assert.ok(sells(keeper).includes('barkeep contract'), `${keeper}'s barkeep contract`);
    }
  });
});

describe('the people themselves', () => {
  test('an evil healer is called the healer, is reckoned a murderer, may be hurt, and raises a murderer', async () => {
    const s = await world();
    const evil = spawn(s, 'evilhealer', 60, 60);
    assert.match(evil.name, / the healer$/);
    assert.equal(evil.kindNotoriety, 6);
    assert.notEqual(evil.invulnerable, true);
    assert.ok(evil.shop?.sells.length, 'and keeps a shop');
    assert.ok(worn(evil, 22), 'in a robe');
    const red = s.person(2, 'Red', 61, 60);
    being(s, red).setDead(true);
    being(s, red).setMurders(5, 5);
    s.scripts.engine.creatureThinks(evil);
    assert.equal(red.gumps.size, 1, 'offered life');
    const [serial, open] = [...red.gumps.entries()].at(-1)!;
    answerGump(red, serial, open.typeId, { button: 1, switches: [], text: new Map() });
    assert.equal(being(s, red).dead, false);
  });

  test('a guildmaster is called the guildmaster of its guild', async () => {
    const s = await world();
    for (let i = 0; i < 12; i++) {
      const smith = spawn(s, 'blacksmithguildmaster', 30 + i, 30);
      assert.match(smith.name, / the blacksmith guildmaster$/);
      assert.ok(smith.shop?.sells.length, 'who sells a smith’s wares');
    }
    // A woman is the guildmistress, where the name holds it.
    for (let i = 0; i < 12; i++) {
      const mage = spawn(s, 'mageguildmaster', 30 + i, 32);
      assert.match(mage.name, mage.female ? / the mage guildmistress$/ : / the mage guildmaster$/);
    }
  });

  test('a hired fighter comes in armour; a town guard who is a man wears plate legs as legs', async () => {
    const s = await world();
    for (let i = 0; i < 8; i++) {
      const fighter = spawn(s, 'hirefighter', 30 + i, 34);
      assert.ok(worn(fighter, 13), 'armour on the chest');
      assert.ok(worn(fighter, 4), 'and on the legs');
    }
    for (let i = 0; i < 8; i++) {
      const guard = spawn(s, 'guard', 30 + i, 36);
      if (guard.body === 400) assert.equal(worn(guard, 4)?.graphic, 0x1411);
    }
  });

  test('Percolem is dressed and holds a bow; Vrulkax wears his kilt as a kilt', async () => {
    const s = await world('tol');
    const percolem = spawn(s, 'percolem', 30, 30);
    assert.equal(worn(percolem, 2)?.graphic, 0x26c2);
    assert.equal(worn(percolem, 5)?.hue, 0x59c);
    const vrulkax = spawn(s, 'vrulkax', 32, 30);
    assert.equal(worn(vrulkax, 24)?.graphic, 0x0408);
    assert.equal(worn(vrulkax, 7), undefined);
  });

  test('a hairstylist turns a gargoyle away', async () => {
    const s = await world('sa');
    spawn(s, 'customhairstylist', 30, 30);
    const gargoyle = s.person(1, 'Horned', 31, 30);
    gargoyle.record.race = gargoyle.race = 'gargoyle';
    being(s, gargoyle).bankBox.add(0x0eed, 60000);
    s.say(gargoyle, 'vendor buy');
    assert.equal(gargoyle.gumps.size, 0, 'no window of services');
    assert.equal(s.clilocs(gargoyle).at(-1), 501522);
    const human = s.person(2, 'Haired', 30, 31);
    being(s, human).bankBox.add(0x0eed, 60000);
    s.say(human, 'vendor buy');
    assert.equal(human.gumps.size, 1);
  });

  test("a man may not wear an elf woman's chest turned the other way", async () => {
    const s = await world('ml');
    const rules = s.world.services.get('race-equipment') as unknown as {
      mayWear(who: Being, thing: Thing): string | undefined;
    };
    const man = being(s, s.person(1, 'Man', 30, 30));
    for (const graphic of [0x2fcb, 0x3181, 0x2b79, 0x3170, 0x2b6d, 0x3164]) {
      const chest = man.pack!.add(graphic, 1);
      assert.ok(chest);
      assert.match(rules.mayWear(man, chest) ?? '', /Only females/, `0x${graphic.toString(16)}`);
    }
  });
});

describe("the townsfolk's guilds", () => {
  const GOLD = 0x0eed;
  const STEALING = SKILL_NAMES.indexOf('Stealing');
  const DAY = 24 * 3600 * 1000;

  test('a guildmaster names its fee; the thieves welcome their own in their own words, and take nobody made within the week', async () => {
    const s = await world();
    const master = spawn(s, 'thiefguildmaster', 31, 30);
    const smith = spawn(s, 'blacksmithguildmaster', 31, 40);
    const thief = s.person(1, 'Thief', 30, 30, { [STEALING]: 100 });
    s.world.addCharacter(thief.record);
    thief.record.playedMs = 3 * DAY;
    thief.record.createdAt = Date.now() - 2 * DAY;
    // Said to nobody by name, nobody answers.
    const before = s.clilocs(thief).length;
    s.say(thief, 'I wish to join');
    assert.equal(s.clilocs(thief).length, before, 'a guildmaster must be named');
    const name = master.name.split(' ')[0];
    s.say(thief, `${name} I wish to join`);
    assert.equal(s.clilocs(thief).at(-1), 501048, 'too young a character for the thieves');
    thief.record.createdAt = Date.now() - 8 * DAY;
    s.say(thief, `${name} I wish to join`);
    // The fee is the client's words with the sum after them (0xCC).
    const fee = s.packets(thief, 0xcc).at(-1);
    assert.ok(fee, 'the fee is said');
    assert.equal(fee.readUInt32BE(14), 1008052);
    assert.ok(fee.toString('latin1').includes('500'), 'with the sum');
    s.world.mobileReceives?.(thief, s.world.mobiles.get(master.serial)!, s.give(thief, GOLD, 500));
    assert.equal(s.clilocs(thief).at(-1), 1008053, 'Stay to the shadows, friend.');
    assert.equal(being(s, thief).saved['npcGuild'], 'thief guildmaster');

    const apprentice = s.person(2, 'Apprentice', 30, 40);
    s.world.addCharacter(apprentice.record);
    apprentice.record.playedMs = 3 * DAY;
    apprentice.record.createdAt = Date.now() - 2 * DAY;
    s.world.mobileReceives?.(
      apprentice,
      s.world.mobiles.get(smith.serial)!,
      s.give(apprentice, GOLD, 500),
    );
    assert.equal(s.clilocs(apprentice).at(-1), 1008054, 'lower prices in shops');
  });
});
