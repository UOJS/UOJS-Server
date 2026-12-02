import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader } from '@uojs/protocol';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import type { Connection } from '../src/network/connection.ts';
import { creature, type Being, type Weapon } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { RUNE } from '../src/world/spellbook.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [NECROMANCY, SPIRIT_SPEAK, CHIVALRY, MAGERY] = [
  'Necromancy',
  'Spirit Speak',
  'Chivalry',
  'Magery',
].map(skill) as [number, number, number, number];
const NECRO_BOOK = 0x2253,
  CHIVALRY_BOOK = 0x2252,
  KATANA = 0x13ff;
const NECRO_REAGENTS = [0x0f78, 0x0f7d, 0x0f8a, 0x0f8e, 0x0f8f];

interface Fame {
  fameOf(who: Being): number;
  karmaOf(who: Being): number;
  title(who: Being, beholder?: Being): string;
}
interface CombatRules {
  blow(attacker: Being, target: Being, weapon: Weapon): number;
}
interface Chivalry {
  tithingOf(who: Being): number;
  blowBonus(attacker: Being, target: Being): number;
}

async function aos() {
  const s = scene();
  s.scripts.builtin(
    creature('test drake', {
      name: 'a drake',
      bodies: [60],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 20,
      fame: 5500,
      karma: -5500,
    }),
  );
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [KATANA, { skill: skill('Swordsmanship'), damage: [5, 26], speed: 58 }],
    ]),
  };
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const fame = s.world.services.get('fame') as unknown as Fame;
  /** A necromancer with every spell of the book, ten of each reagent, and a master's skills. */
  const necromancer = (serial: number, x: number): Mobile => {
    const m = s.person(serial, `N${serial}`, x, 30, { [NECROMANCY]: 100, [SPIRIT_SPEAK]: 100 });
    const pack = s.world.items.equippedOn(m.serial, 21);
    const book = s.world.items.create(NECRO_BOOK, {
      kind: 'container',
      parent: pack?.serial ?? 0,
      x: 1,
      y: 1,
    });
    s.world.items.setData(book, { spells: 'ffff' });
    for (const reagent of NECRO_REAGENTS)
      s.world.items.create(
        reagent,
        { kind: 'container', parent: pack?.serial ?? 0, x: 2, y: 2 },
        10,
      );
    m.mana = m.manaMax = 100;
    return m;
  };
  /** A paladin with the book and so many tithing points. */
  const paladin = (serial: number, x: number, tithing: number): Mobile => {
    const m = s.person(serial, `P${serial}`, x, 30, { [CHIVALRY]: 100 });
    const pack = s.world.items.equippedOn(m.serial, 21);
    const book = s.world.items.create(CHIVALRY_BOOK, {
      kind: 'container',
      parent: pack?.serial ?? 0,
      x: 1,
      y: 1,
    });
    s.world.items.setData(book, { spells: '03ff' });
    being(m).save('tithing', tithing);
    m.mana = m.manaMax = 100;
    return m;
  };
  const count = (mobile: Mobile, graphic: number): number =>
    s.world.items
      .childrenOf(s.world.items.equippedOn(mobile.serial, 21)?.serial ?? 0)
      .filter((item) => item.itemId === graphic)
      .reduce((sum, item) => sum + item.amount, 0);
  return { s, being, fame, necromancer, paladin, count };
}

describe('the schools of Age of Shadows', () => {
  test('Pain Spike: harm through everything by Spirit Speak, given back ten seconds later; its reagents, its mana and its karma spent', async () => {
    const { s, being, fame, necromancer, count } = await aos();
    const n = necromancer(1, 30);
    const target = s.person(2, 'T', 31, 30);
    const [hits, reagents] = [target.hits, count(n, 0x0f8f)];
    withLuck(0.99, () => s.cast(n, 109, target));
    // A tenth of a hundred Spirit Speak less the target's Resisting Spells, and eighteen on a player.
    assert.equal(
      target.hits,
      hits - Math.trunc((100 - being(target).skill('Resisting Spells')) / 10 + 18),
    );
    assert.equal(n.mana, 100 - 5);
    assert.equal(count(n, 0x0f8f), reagents - 1);
    // Forty, and ten for each quarter second of the spell's second and a quarter.
    assert.equal(fame.karmaOf(being(n)), -90);
    s.clock.advance(10_100);
    assert.equal(target.hits, hits);
  });

  test('Lich Form: the body, the resistances and the mana it brings, and undone when cast again; Mind Rot makes spells dearer', async () => {
    const { s, being, necromancer } = await aos();
    const n = necromancer(1, 30);
    withLuck(0, () => s.cast(n, 107));
    assert.equal(n.body, 749);
    assert.deepEqual(being(n).resistMod('necromancer form'), { fire: -10, cold: 10, poison: 10 });
    s.clock.advance(3000);
    withLuck(0, () => s.cast(n, 107));
    assert.equal(n.body, 400);
    assert.equal(being(n).resistMod('necromancer form'), undefined);

    // Mind Rot on a mage: a quarter more for every spell.
    const mage = s.person(3, 'M', 31, 30, { [MAGERY]: 100 });
    s.clock.advance(3000);
    withLuck(0, () => s.cast(n, 108, mage));
    mage.mana = 100;
    withLuck(0, () => s.cast(mage, 5, n));
    // Magic Arrow's four, a quarter more (from the hundred given, whatever the cast taught).
    assert.equal(mage.mana, 95);
  });

  test('Chivalry: tithing spent, Close Wounds by karma and skill, Enemy of One naming its enemy at the first blow', async () => {
    const { s, being, paladin } = await aos();
    const chivalry = s.world.services.get('chivalry') as unknown as Chivalry;
    const p = paladin(1, 30, 100);
    const friend = s.person(2, 'F', 31, 30);
    friend.hits = 20;
    withLuck(0, () => s.cast(p, 202, friend));
    // sqrt(0 + 20000 + 10000) / 6, and nothing more on these dice.
    assert.equal(friend.hits, 20 + Math.trunc(Math.trunc(Math.sqrt(30000)) / 6));
    assert.equal(chivalry.tithingOf(being(p)), 90);
    // Without the points the spell is not even begun.
    being(p).save('tithing', 5);
    s.clock.advance(3000);
    withLuck(0, () => s.cast(p, 206));
    assert.equal(s.clilocs(p).at(-1), 1060173);
    being(p).save('tithing', 100);
    withLuck(0, () => s.cast(p, 206));
    const drake = s.npcs.spawn('testdrake', { map: 0, x: 31, y: 31, z: 0 }, 0);
    const other = s.npcs.spawn('testdrake', { map: 0, x: 32, y: 31, z: 0 }, 0);
    assert.ok(drake && other);
    // The first blow names every drake the enemy: ten, and nine tenths of what Chivalry is past forty.
    assert.equal(chivalry.blowBonus(being(p), being(drake)), 64);
    assert.equal(chivalry.blowBonus(being(p), being(other)), 64);
    assert.equal(chivalry.blowBonus(being(p), being(friend)), 0);
  });

  test("Horrific Beast's claws strike for five to fifteen; a silver weapon hits a necromancer's other forms a quarter harder", async () => {
    const { s, being, necromancer } = await aos();
    const combat = s.world.services.get('combat-rules') as unknown as CombatRules;
    const n = necromancer(1, 30);
    const fighter = s.person(2, 'F', 31, 30);
    const [me, them] = [being(n), being(fighter)];
    const fists = withLuck(0, () => combat.blow(me, them, me.weapon));
    withLuck(0, () => s.cast(n, 106));
    assert.equal(n.body, 746);
    // The least the claws do is five, a quarter more for the form's Damage Increase, against one or two for fists.
    const claws = withLuck(0, () => combat.blow(me, them, me.weapon));
    assert.ok(claws > fists * 2, `claws ${claws} against fists ${fists}`);
    s.clock.advance(3000);
    withLuck(0, () => s.cast(n, 106));
    assert.equal(n.body, 400);

    const katana = s.world.items.create(KATANA, {
      kind: 'equipped',
      parent: fighter.serial,
      layer: 1,
    });
    s.scripts.thing(katana).set('slayer', 'silver');
    const plain = withLuck(0, () => combat.blow(them, me, them.weapon));
    s.clock.advance(3000);
    withLuck(0, () => s.cast(n, 107));
    assert.equal(n.body, 749);
    const lich = withLuck(0, () => combat.blow(them, me, them.weapon));
    assert.equal(lich, Math.floor(plain * 1.25));
  });

  test('Wraith Form: a wraith recalls without fail, though it knows no Magery', async () => {
    const { s, necromancer } = await aos();
    const n = necromancer(1, 30);
    const rune = s.world.items.create(RUNE, {
      kind: 'container',
      parent: s.world.items.equippedOn(n.serial, 21)?.serial ?? 0,
      x: 1,
      y: 1,
    });
    s.world.items.setData(rune, { mark: { map: 0, x: 20, y: 20, z: 0 } });
    // Without the form, no Magery is a fizzle.
    assert.deepEqual(
      withLuck(0.99, () => s.cast(n, 32, rune)),
      ['Select Marked item.', 'The spell fizzles.'],
    );
    assert.deepEqual([n.x, n.y], [30, 30]);
    s.clock.advance(3000);
    withLuck(0, () => s.cast(n, 116));
    assert.equal(n.body, 748);
    s.clock.advance(3000);
    withLuck(0.99, () => s.cast(n, 32, rune));
    assert.deepEqual([n.x, n.y], [20, 20]);
  });

  test("the client's macros: open a school's book by its number, and cast a spell from a book", async () => {
    const { s, necromancer, paladin } = await aos();
    const n = necromancer(1, 30);
    const textCommand = magicHandlers.find(([id]) => id === 0x12)?.[1].handle;
    assert.ok(textCommand);
    const send = (mobile: typeof n, type: number, text: string): void => {
      const conn = {
        mobile,
        ctx: { world: s.world, magic: s.magic, skills: s.skills, scripts: s.scripts },
      } as unknown as Connection;
      void textCommand(
        conn,
        new PacketReader(Buffer.from([type, ...Buffer.from(text + '\u0000', 'latin1')])),
      );
    };
    const pack = s.world.items.equippedOn(n.serial, 21);
    const book = (graphic: number) =>
      s.world.items.childrenOf(pack?.serial ?? 0).find((item) => item.itemId === graphic);
    const opened = (mobile: typeof n): number[] =>
      s.packets(mobile, 0x24).map((p) => p.readUInt32BE(1));
    send(n, 0x43, '2');
    assert.deepEqual(opened(n), [book(NECRO_BOOK)?.serial]);
    // A mage's book (the one everyone here carries), and none for a paladin's that is not there.
    send(n, 0x43, '1');
    send(n, 0x43, '3');
    assert.equal(opened(n).length, 2);
    // Cast from a book: the spell's number, then the book's serial.
    const p = paladin(2, 31, 100);
    p.hits = 20;
    s.clock.advance(800);
    withLuck(0, () => send(p, 0x27, `202 ${book(CHIVALRY_BOOK)?.serial ?? 0}`));
    for (let waited = 0; waited < 2600 && !p.targetRequest; waited += 50) s.clock.advance(50);
    assert.ok(p.targetRequest, 'Close Wounds asks whom to heal');
  });

  test("fame and karma: a kill earns a hundredth of a creature's, three tenths more on Felucca; the paperdoll says what one is", async () => {
    const { s, being, fame } = await aos();
    const hunter = s.person(1, 'Hunter', 30, 30);
    const drake = s.npcs.spawn('testdrake', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(drake);
    s.combat.kill(drake, hunter);
    assert.deepEqual([fame.fameOf(being(hunter)), fame.karmaOf(being(hunter))], [55 + 15, 55 + 15]);
    being(hunter).save('fame', 12000);
    being(hunter).save('karma', 12000);
    assert.equal(fame.title(being(hunter)), 'The Glorious Lord Hunter');
  });
});
