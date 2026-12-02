import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Weapon } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { moveMobile } from '../src/world/presence.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  BOOK_OF_BUSHIDO,
  BOOK_OF_NINJITSU,
  NECROMANCER_SPELLBOOK,
} from '../src/world/spellbook.ts';
import mirrorImage from '../scripts/game/creatures/summoned/mirror-image.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Mondain's Legacy's changes to the schools of spells there were already:
 * Necromancy, Chivalry, Bushido, Ninjitsu and Magery. Each is tried in
 * Mondain's Legacy, and in the era before it (Samurai Empire), where it must
 * be as it was.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [MAGERY, NECROMANCY, SPIRIT_SPEAK, NINJITSU, BUSHIDO, HIDING, STEALTH] = [
  'Magery',
  'Necromancy',
  'Spirit Speak',
  'Ninjitsu',
  'Bushido',
  'Hiding',
  'Stealth',
].map(skill) as [number, number, number, number, number, number, number];
const [SWORDS, TACTICS, PARRYING, ARCHERY, CHIVALRY] = [
  'Swordsmanship',
  'Tactics',
  'Parrying',
  'Archery',
  'Chivalry',
].map(skill) as [number, number, number, number, number];
const NECRO_REAGENTS = [0x0f78, 0x0f7d, 0x0f8a, 0x0f8e, 0x0f8f];

const KATANA = 0x13ff,
  BOW = 0x13b2,
  WAND = 0xdf2;
const [MAGIC_ARROW, TELEPORT, NIGHT_SIGHT, POLYMORPH] = [5, 22, 6, 56];
const [POISON_STRIKE, WITHER, EXORCISM] = [110, 115, 117];
const [CONFIDENCE, EVASION] = [402, 403];
const [FOCUS_ATTACK, DEATH_STRIKE, ANIMAL_FORM, KI_ATTACK, SURPRISE_ATTACK, BACKSTAB] = [
  501, 502, 503, 504, 505, 506,
];
const MIRROR_IMAGE = 508;

interface Moves {
  current(who: Being): number | undefined;
  clear(who: Being): void;
  forBlow(a: Being, t: Being): { scalar: number; ignoreArmour: boolean } | undefined;
  landed(attacker: Being, target: Being, weapon: Weapon, dealt: number): void;
  parryScalar(who: Being): number;
  evadesSpell(who: Being): boolean;
  stances(who: Being): { confident: boolean; evading: boolean; countering: boolean };
  formOf(who: Being): string | undefined;
  clonesOf(who: Being): number;
  marked(who: Being): boolean;
}
interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
}
interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
}
interface Necromancy {
  bloodOath(caster: Being, target: Being): string | undefined;
}
interface Chivalry {
  removeCurse(caster: Being, target: Being): void;
}
interface Fame {
  karmaOf(who: Being): number;
}
interface MagicService {
  cast(caster: Being, id: number, scroll?: unknown, options?: { wand?: unknown }): void;
}

async function world(era: EraKey) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.scripts.builtin(mirrorImage);
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        KATANA,
        {
          skill: SWORDS,
          damage: [10, 28],
          speed: 56,
          aos: { damage: [10, 14], speed: 46, abilities: ['DoubleStrike', 'ArmorIgnore'] },
        },
      ],
      [
        BOW,
        {
          skill: ARCHERY,
          damage: [9, 41],
          speed: 20,
          ranged: { range: 10, effect: 0xf42, ammo: 0xf3f },
          aos: { damage: [15, 19], speed: 25, abilities: ['ParalyzingBlow', 'MortalStrike'] },
        },
      ],
    ]),
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const moves = service<Moves>('moves');
  const fame = service<Fame>('fame');
  /** Something held in hand, as the client's layer one (or two, for a bow). */
  const hold = (mobile: Mobile, graphic: number, layer = 1): ItemRecord =>
    s.world.items.create(graphic, { kind: 'equipped', parent: mobile.serial, layer });
  /** A master necromancer with a full book and reagents. */
  const necromancer = (serial: number, x: number, y = 30): Mobile => {
    const m = s.person(serial, `N${serial}`, x, y, { [NECROMANCY]: 100, [SPIRIT_SPEAK]: 100 });
    const pack = s.world.items.equippedOn(m.serial, 21)!;
    const book = s.world.items.create(NECROMANCER_SPELLBOOK, {
      kind: 'container',
      parent: pack.serial,
      x: 1,
      y: 1,
    });
    s.world.items.setData(book, { spells: '1ffff' });
    for (const reagent of NECRO_REAGENTS)
      s.world.items.create(reagent, { kind: 'container', parent: pack.serial, x: 2, y: 2 }, 10);
    m.mana = m.manaMax = 100;
    return m;
  };
  /** A ninja or a samurai: both books, plenty of mana, the skills said, and a katana unless not. */
  const fighter = (
    serial: number,
    x: number,
    skills: Record<number, number>,
    armed = true,
  ): Mobile => {
    const m = s.person(serial, `F${serial}`, x, 30, skills);
    m.mana = m.manaMax = 100;
    m.dex = 100;
    s.give(m, BOOK_OF_NINJITSU);
    s.give(m, BOOK_OF_BUSHIDO);
    if (armed) hold(m, KATANA);
    return m;
  };
  /** One swing: wait out the last, attack, let the first blow come, stop. The dice are held at `luck`. */
  const swing = (a: Mobile, b: Mobile, luck = 0): void =>
    withLuck(luck, () => {
      const combat = service<Combat>('combat');
      s.clock.advance(5000);
      combat.attack(being(a), being(b));
      s.clock.advance(60);
      combat.stop(being(a));
      combat.stop(being(b));
    });
  /** Hides someone and has them move quietly, as the skills do at their best. */
  const sneak = (m: Mobile): void => {
    s.clock.advance(11_000);
    withLuck(0, () => s.skills.use(m, HIDING));
    s.clock.advance(11_000);
    withLuck(0, () => s.skills.use(m, STEALTH));
    assert.ok(being(m).hidden && being(m).stealthSteps > 0, 'moving quietly');
  };
  /** Begins one of Bushido's or Ninjitsu's abilities that are cast, the dice held, and lets three tenths of a second pass. */
  const begin = (m: Mobile, id: number): void => {
    s.clock.advance(3000);
    m.mana = m.manaMax;
    withLuck(0, () => {
      s.magic.cast(m, id);
      s.clock.advance(300);
    });
  };
  return { s, being, service, moves, fame, hold, necromancer, fighter, swing, sneak, begin };
}

const BOTH = ['se', 'ml'] as const;

describe("Necromancy and Chivalry from Mondain's Legacy on", () => {
  test('Poison Strike: from 32 to 40, two seconds to cast, and the karma of two seconds', async () => {
    for (const era of BOTH) {
      const { s, being, fame, necromancer } = await world(era);
      const ml = era === 'ml';
      const necro = necromancer(1, 30);
      const foe = s.person(2, 'Foe', 31, 30);
      // At their own most: hit points set past it are cut back to it from Mondain's Legacy on.
      foe.hits = foe.hitsMax;
      const karma = fame.karmaOf(being(necro));
      s.clock.advance(2000);
      withLuck(0, () => s.magic.cast(necro, POISON_STRIKE));
      s.clock.advance(1600);
      assert.equal(necro.targetRequest !== undefined, !ml, `${era}: aiming after 1.6 s`);
      s.clock.advance(500);
      assert.ok(necro.targetRequest, `${era}: aiming after 2.1 s`);
      const hits = foe.hits;
      withLuck(0, () => s.pick(necro, foe));
      // The least roll, by Spirit Speak (300 + 900) / 1000: 32 × 1.2 = 38 from Mondain's Legacy on, 36 × 1.2 = 43 before.
      assert.equal(hits - foe.hits, ml ? 38 : 43, era);
      // Forty, and ten for each quarter second.
      assert.equal(karma - fame.karmaOf(being(necro)), ml ? 120 : 100, era);
    }
  });

  test('Wither reaches four tiles from Mondain’s Legacy on, five before', async () => {
    for (const era of BOTH) {
      const { s, being, necromancer } = await world(era);
      const necro = necromancer(1, 30);
      const near = s.person(2, 'Near', 34, 30);
      const far = s.person(3, 'Far', 35, 30);
      // Criminals: Wither passes over the innocent.
      being(near).setCriminal(true);
      being(far).setCriminal(true);
      const [nearHits, farHits] = [near.hits, far.hits];
      withLuck(0, () => s.cast(necro, WITHER));
      assert.ok(near.hits < nearHits, `${era}: four tiles away`);
      assert.equal(far.hits < farHits, era === 'se', `${era}: five tiles away`);
    }
  });

  test('Exorcism reaches forty-eight tiles from its altar from Mondain’s Legacy on, eighteen before', async () => {
    for (const era of BOTH) {
      const { s, being, necromancer } = await world(era);
      const spawns = s.world.services.get('champion-spawns') as unknown as { generate(): number };
      assert.ok(spawns.generate() > 0);
      // The Fire dungeon's spawn, on Felucca.
      const necro = necromancer(1, 5814);
      s.world.relocate(necro, { map: 0, x: 5816, y: 1350, z: 0 });
      const altar = s.scripts.engine
        .thingsNear(being(necro), 18)
        .find((thing) => thing.graphic === 0x0fea);
      assert.ok(altar?.spot, 'the altar');
      // A ghost thirty tiles from the altar.
      const ghost = s.person(2, 'Ghost', altar.spot.x + 30, altar.spot.y);
      s.combat.kill(ghost, necro);
      for (const corpse of s.scripts.engine.corpses()) corpse.remove();
      const was = [ghost.x, ghost.y];
      s.clock.advance(2000);
      necro.mana = necro.manaMax;
      s.magic.cast(necro, EXORCISM);
      withLuck(0, () => s.clock.advance(2500));
      assert.equal(
        ghost.x !== was[0] || ghost.y !== was[1],
        era === 'ml',
        `${era}: sent to a shrine`,
      );
    }
  });

  test('Remove Curse breaks a Blood Oath from Mondain’s Legacy on, not before', async () => {
    for (const era of BOTH) {
      const { s, being, service, necromancer } = await world(era);
      const necro = necromancer(1, 30);
      const bound = s.person(2, 'Bound', 31, 30);
      const paladin = s.person(3, 'Paladin', 32, 30, { [CHIVALRY]: 100 });
      assert.equal(
        service<Necromancy>('necromancy').bloodOath(being(necro), being(bound)),
        undefined,
      );
      // At no karma a quarter's chance; the dice say yes.
      withLuck(0, () => service<Chivalry>('chivalry').removeCurse(being(paladin), being(bound)));
      const broken = era === 'ml';
      assert.equal(s.clilocs(bound).includes(1061620), broken, `${era}: the bound told`);
      assert.equal(s.clilocs(necro).includes(1061620), broken, `${era}: the caster told`);
      // Once broken, the caster may swear another at once.
      const again = service<Necromancy>('necromancy').bloodOath(being(necro), being(bound));
      assert.equal(again, broken ? undefined : 'You are already bonded in a Blood Oath.', era);
    }
  });
});

describe("Bushido and Ninjitsu from Mondain's Legacy on", () => {
  test('Focus Attack for Ninjitsu 30 and ten mana; Backstab for 40 and Surprise Attack for 60', async () => {
    for (const era of BOTH) {
      const { s, being, moves, fighter, swing, sneak } = await world(era);
      const ml = era === 'ml';
      const a = fighter(1, 30, { [NINJITSU]: 35, [SWORDS]: 100, [TACTICS]: 100 });
      const b = s.person(2, 'T', 31, 30);
      b.hits = b.hitsMax = 500;
      s.cast(a, FOCUS_ATTACK);
      assert.equal(moves.current(being(a)), ml ? FOCUS_ATTACK : undefined, era);
      if (ml) {
        a.mana = 100;
        swing(a, b);
        assert.equal(a.mana, 90, 'ten mana');
      } else assert.ok(s.clilocs(a).includes(1063013), 'Ninjitsu 60 wanted');

      // Thirty-five: Backstab wants forty from Mondain's Legacy on (twenty before), Surprise Attack sixty (thirty before).
      const c = fighter(3, 33, { [NINJITSU]: 35, [HIDING]: 100, [STEALTH]: 100 });
      sneak(c);
      s.cast(c, BACKSTAB);
      assert.equal(moves.current(being(c)), ml ? undefined : BACKSTAB, `${era}: Backstab`);
      sneak(c);
      s.cast(c, SURPRISE_ATTACK);
      assert.equal(moves.current(being(c)), ml ? undefined : SURPRISE_ATTACK, `${era}: Surprise`);
      c.skills[NINJITSU] = 600;
      moves.clear(being(c));
      sneak(c);
      s.cast(c, SURPRISE_ATTACK);
      assert.equal(moves.current(being(c)), SURPRISE_ATTACK, `${era}: Surprise at sixty`);
    }
  });

  test('Ki Attack is refused with a bow from Mondain’s Legacy on', async () => {
    for (const era of BOTH) {
      const { s, being, moves, fighter, hold } = await world(era);
      const a = fighter(1, 30, { [NINJITSU]: 100, [ARCHERY]: 100 }, false);
      hold(a, BOW, 2);
      s.clock.advance(1000);
      a.mana = 100;
      s.magic.cast(a, KI_ATTACK);
      const refused = era === 'ml';
      assert.equal(s.clilocs(a).includes(1075858), refused, era);
      assert.equal(s.clilocs(a).includes(1063099), !refused, era); // Your Ki Attack must be complete within 2 seconds for the damage bonus!
      assert.equal(moves.current(being(a)), refused ? undefined : KI_ATTACK, era);
    }
  });

  test('Death Strike: by Hiding and Stealth, no more for a second strike, halved from a bow', async () => {
    for (const era of BOTH) {
      const { s, being, moves, fighter, hold } = await world(era);
      const ml = era === 'ml';
      const a = fighter(1, 30, { [NINJITSU]: 100, [HIDING]: 100, [STEALTH]: 100 });
      const b = s.person(2, 'T', 31, 30);
      b.hits = b.hitsMax = 500;
      // An elf, who heals no faster for being one: a human's two more a tick would win back what the mark does.
      b.race = 'elf';
      const strike = (): void => {
        s.cast(a, DEATH_STRIKE);
        assert.equal(moves.current(being(a)), DEATH_STRIKE);
        withLuck(0, () => moves.landed(being(a), being(b), being(a).weapon, 10));
        assert.equal(moves.marked(being(b)), true);
      };
      /** What the mark does when it goes off after five seconds. */
      const fiveSeconds = (): number => {
        const hits = b.hits;
        s.clock.advance(5100);
        assert.equal(moves.marked(being(b)), false);
        return hits - b.hits;
      };
      // Standing still: 100 / 9 × (0.3 + 0.7 × 200 / 220) = 10 from Mondain's Legacy on; 100 / 80 × 10 = 12 before.
      strike();
      const still = fiveSeconds();
      assert.ok((ml ? [9, 10] : [11, 12]).includes(still), `${era}: ${still}`);
      // A second strike on one who has stepped: Ninjitsu / 15 more before Mondain's Legacy, nothing from it on.
      strike();
      moveMobile(s.world, b, { x: 31, y: 31, z: 0 }, 4);
      strike();
      const second = fiveSeconds();
      assert.ok((ml ? [9, 10] : [17, 18]).includes(second), `${era}: ${second}`);
      // From a bow: halved from Mondain's Legacy on.
      s.world.items.delete(s.world.items.equippedOn(a.serial, 1)!);
      hold(a, BOW, 2);
      strike();
      const bow = fiveSeconds();
      assert.ok((ml ? [4, 5] : [11, 12]).includes(bow), `${era}: ${bow}`);
    }
  });

  test('Evasion: fifty learnt in the weapon’s skill, a time and a parry by Bushido, and no spell evaded while casting', async () => {
    for (const era of BOTH) {
      const { s, being, moves, fighter, begin } = await world(era);
      const ml = era === 'ml';
      // Forty points of Swordsmanship, and twenty more lent: not enough from Mondain's Legacy on.
      const weak = fighter(1, 30, { [BUSHIDO]: 100, [SWORDS]: 40 });
      being(weak).setSkillMod('test', 'Swordsmanship', 20);
      begin(weak, EVASION);
      assert.equal(
        s
          .told(weak)
          .includes('Your skill with your equipped weapon must be 50 or higher to use Evasion.'),
        ml,
        era,
      );
      assert.equal(moves.stances(being(weak)).evading, !ml, era);

      const a = fighter(2, 32, { [BUSHIDO]: 100, [SWORDS]: 100, [PARRYING]: 100, [NINJITSU]: 100 });
      // Evading from 0.15 s on (its quarter second, begun a tenth early).
      begin(a, EVASION);
      assert.equal(moves.stances(being(a)).evading, true);
      // At a hundred: 1 + 0.16 + 40 × 0.004 from Mondain's Legacy on; half as much again before.
      assert.ok(Math.abs(moves.parryScalar(being(a)) - (ml ? 1.32 : 1.5)) < 1e-9, era);
      // Not while casting, from Mondain's Legacy on: a Mirror Image being called up.
      // (Once Evasion's own wait is over, at 2.3 s.)
      s.clock.advance(2000);
      s.magic.cast(a, MIRROR_IMAGE);
      assert.ok(being(a).casting, 'casting');
      assert.equal(
        withLuck(0, () => moves.evadesSpell(being(a))),
        !ml,
        `${era}: while casting`,
      );
      s.clock.advance(1600);
      assert.equal(
        withLuck(0, () => moves.evadesSpell(being(a))),
        true,
        `${era}: not casting`,
      );
      // Three seconds, and a second for each twenty points above sixty: five, from Mondain's Legacy on; eight before.
      s.clock.advance(1000);
      assert.equal(moves.stances(being(a)).evading, true, `${era}: at 4.9 s`);
      s.clock.advance(400);
      assert.equal(moves.stances(being(a)).evading, !ml, `${era}: at 5.3 s`);
      s.clock.advance(2600);
      assert.equal(moves.stances(being(a)).evading, !ml, `${era}: at 7.9 s`);
      s.clock.advance(400);
      assert.equal(moves.stances(being(a)).evading, false, `${era}: at 8.3 s`);
    }
  });

  test('Evasion with a grandmaster’s Anatomy and Tactics above a hundred Bushido: a second more, ten per cent more', async () => {
    const { s, being, moves, fighter, begin } = await world('ml');
    const a = fighter(1, 30, {
      [BUSHIDO]: 120,
      [SWORDS]: 100,
      [skill('Anatomy')]: 100,
      [TACTICS]: 100,
    });
    begin(a, EVASION);
    // 1 + 0.16 + 60 × 0.004 + 0.1.
    assert.ok(Math.abs(moves.parryScalar(being(a)) - 1.5) < 1e-9);
    // 3 + 60 / 20 + 1 = 7 seconds, from 0.15 s.
    s.clock.advance(6700);
    assert.equal(moves.stances(being(a)).evading, true);
    s.clock.advance(300);
    assert.equal(moves.stances(being(a)).evading, false);
  });

  test('Mirror Image for Ninjitsu 20 from Mondain’s Legacy on, 40 before', async () => {
    for (const era of BOTH) {
      const { s, being, moves, fighter } = await world(era);
      const a = fighter(1, 30, { [NINJITSU]: 30 });
      withLuck(0, () => s.cast(a, MIRROR_IMAGE));
      s.clock.advance(2000);
      assert.equal(moves.clonesOf(being(a)), era === 'ml' ? 1 : 0, era);
      assert.equal(s.clilocs(a).includes(1063013), era === 'se', era);
    }
  });

  test('Animal Form costs ten mana from Mondain’s Legacy on, as a form is taken or left, with a longer wait after', async () => {
    for (const era of BOTH) {
      const { s, being, moves, fighter } = await world(era);
      const ml = era === 'ml';
      const a = fighter(1, 30, { [NINJITSU]: 100 });
      const cast = (): void =>
        withLuck(0, () => {
          s.clock.advance(3000);
          s.magic.cast(a, ANIMAL_FORM);
          s.clock.advance(1000);
        });
      a.mana = 100;
      cast();
      // Nothing is spent until a form is chosen.
      assert.equal(a.mana, 100, era);
      const [serial, open] = [...a.gumps.entries()].at(-1)!;
      // The rabbit.
      withLuck(0, () => s.answer(a, serial, open.typeId, 13));
      assert.equal(moves.formOf(being(a)), 'rabbit');
      assert.equal(a.mana, ml ? 90 : 100, era);
      a.mana = 100;
      cast();
      assert.equal(moves.formOf(being(a)), undefined);
      assert.equal(a.mana, ml ? 90 : 100, era);
      // Two and a half seconds after, from Mondain's Legacy on; a second and three quarters before.
      s.clock.advance(2000);
      const told = s.told(a).length;
      s.magic.cast(a, CONFIDENCE);
      assert.equal(
        s.told(a).slice(told).includes('You have not yet recovered from casting a spell.'),
        ml,
        era,
      );
      // Short of the mana, it is not begun.
      if (ml) {
        a.mana = 5;
        s.clock.advance(3000);
        s.magic.cast(a, ANIMAL_FORM);
        assert.ok(s.clilocs(a).includes(1060174));
      }
    }
  });
});

describe("Magery from Mondain's Legacy on", () => {
  test('a spell reaches ten tiles, unless staff say otherwise; Teleport eleven, Night Sight twelve', async () => {
    for (const era of BOTH) {
      const { s } = await world(era);
      const ml = era === 'ml';
      const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
      const foe = s.person(2, 'Foe', 41, 30);
      /** Casts, once the last spell's wait is over, and says what the caster was told. */
      const cast = (id: number, at: Mobile | { x: number; y: number }): string[] => {
        s.clock.advance(2000);
        const told = s.cast(mage, id, at);
        assert.ok(!told.includes('You have not yet recovered from casting a spell.'));
        return told;
      };
      const hits = foe.hits;
      const told = cast(MAGIC_ARROW, foe);
      assert.equal(told.includes('That is too far away.'), ml, `${era}: eleven tiles`);
      s.clock.advance(2000);
      assert.equal(foe.hits < hits, !ml, `${era}: struck`);
      const friend = s.person(3, 'Friend', 42, 30);
      assert.equal(
        cast(NIGHT_SIGHT, friend).includes('That is too far away.'),
        false,
        `${era}: Night Sight at twelve`,
      );
      // Teleport: eleven tiles from Mondain's Legacy on, twelve before.
      cast(TELEPORT, { x: 30, y: 42 });
      assert.deepEqual([mage.x, mage.y], ml ? [30, 30] : [30, 42], `${era}: teleport twelve`);
      s.world.relocate(mage, { map: 0, x: 30, y: 30, z: 0 });
      cast(TELEPORT, { x: 30, y: 41 });
      assert.deepEqual([mage.x, mage.y], [30, 41], `${era}: teleport eleven`);
      // Staff's own reach holds over the era's.
      if (ml) {
        s.world.relocate(mage, { map: 0, x: 30, y: 30, z: 0 });
        s.scripts.setSetting('system:magic', 'range', 12);
        assert.equal(cast(MAGIC_ARROW, foe).includes('That is too far away.'), false);
      }
    }
  });

  test('from a wand, a Magery spell takes (3 + circle) quarter seconds from Mondain’s Legacy on, with no Faster Casting', async () => {
    for (const era of BOTH) {
      const { s, being, hold } = await world(era);
      const mage = s.person(1, 'Mage', 30, 30);
      being(mage).data['laid test'] = { castSpeed: 2 };
      const wand = hold(mage, WAND);
      s.world.items.setData(wand, { props: { charges: 5 } });
      const magic = s.world.services.get('magic') as unknown as MagicService;
      s.clock.advance(2000);
      magic.cast(being(mage), MAGIC_ARROW, undefined, { wand: s.scripts.thing(wand) });
      s.clock.advance(50);
      assert.equal(mage.targetRequest !== undefined, era === 'se', `${era}: at once`);
      // A first-circle spell: a second, less the tenth it begins early by and the tenth every casting does (as from a book).
      s.clock.advance(700);
      assert.equal(mage.targetRequest !== undefined, era === 'se', `${era}: after 0.75 s`);
      s.clock.advance(100);
      assert.ok(mage.targetRequest, `${era}: after 0.85 s`);
    }
  });

  test("beginning a spell lets go of a weapon's special move from Mondain's Legacy on", async () => {
    for (const era of BOTH) {
      const { s, being, service, fighter } = await world(era);
      // Tactics as well, which a weapon's move asks from Mondain's Legacy on.
      const a = fighter(1, 30, { [BUSHIDO]: 100, [SWORDS]: 100, [TACTICS]: 100 });
      const specials = service<Specials>('weapon-abilities');
      specials.choose(being(a), 1);
      const chosen = specials.chosen(being(a));
      assert.ok(chosen, 'a move chosen');
      s.clock.advance(3000);
      s.magic.cast(a, CONFIDENCE);
      assert.equal(specials.chosen(being(a)), era === 'ml' ? undefined : chosen, era);
    }
  });

  test('Polymorph has no end from Mondain’s Legacy on, and cast again it ends', async () => {
    for (const era of BOTH) {
      const { s } = await world(era);
      const ml = era === 'ml';
      const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
      s.clock.advance(2000);
      s.magic.cast(mage, POLYMORPH);
      const [serial, open] = [...mage.gumps.entries()].at(-1)!;
      // The first shape: a chicken.
      s.answer(mage, serial, open.typeId, 2);
      withLuck(0, () => s.clock.advance(3000));
      assert.equal(mage.body, 0xd0, `${era}: a chicken`);
      // A hundred seconds of Magery, and then some.
      s.clock.advance(101_000);
      assert.equal(mage.body, ml ? 0xd0 : 400, `${era}: after a hundred seconds`);
      if (!ml) continue;
      const mana = mage.mana;
      const told = s.told(mage).length;
      const windows = mage.gumps.size;
      s.magic.cast(mage, POLYMORPH);
      assert.equal(mage.body, 400, 'its own shape');
      assert.equal(mage.mana, mana, 'at no cost');
      assert.equal(mage.gumps.size, windows, 'no window');
      assert.deepEqual(s.told(mage).slice(told), ['You return to your own shape.']);
    }
  });

  test('cast again under Polymorph before Mondain’s Legacy, it is refused', async () => {
    const { s } = await world('se');
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    s.clock.advance(2000);
    s.magic.cast(mage, POLYMORPH);
    const [serial, open] = [...mage.gumps.entries()].at(-1)!;
    s.answer(mage, serial, open.typeId, 2);
    withLuck(0, () => s.clock.advance(3000));
    s.clock.advance(2000);
    s.magic.cast(mage, POLYMORPH);
    assert.ok(s.told(mage).includes('You are already under a similar effect.'));
    assert.equal(mage.body, 0xd0);
  });
});
