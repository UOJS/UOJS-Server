import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, system, type Being, type Thing, type Weapon } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { Damageable } from '../scripts/game/combat/damageable.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The law, the fight and things that may be struck, as the second pass of the
 * audit left them: harming one of the townsfolk the law protects, a kind that
 * is blue but may be fought freely, a murderer's penalty, a low-quality
 * weapon and a slayer's enemies before Age of Shadows, a kind's own sounds,
 * what a blow at a thing is made of, and a lancer's Dismount.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SWORDS, FENCING, TACTICS, MAGERY] = ['Swordsmanship', 'Fencing', 'Tactics', 'Magery'].map(
  skill,
) as [number, number, number, number];
const KATANA = 0x13ff;
const LANCE = 0x26c0;
const MOUNT_LAYER = 25;

interface Rules {
  blow(attacker: Being, target: Being, weapon: Weapon, more?: number): number;
}
interface LawScript {
  harmful(attacker: Being, target: Being): void;
  murdererPenalty(who: Being): boolean;
  heatOfBattle(who: Being, aggressedOnly?: boolean): boolean;
}

async function world(era?: 'aos' | 'se' | 'ml' | 'sa' | 'hs') {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.builtin(
    creature('test pilgrim', {
      name: 'a pilgrim',
      bodies: [400],
      hits: [50, 50],
      damage: [1, 2],
      notoriety: 'innocent',
    }),
  );
  s.scripts.builtin(
    creature('test sprite', {
      name: 'a sprite',
      bodies: [128],
      hits: [50, 50],
      damage: [1, 2],
      notoriety: 'innocent',
      initialInnocent: true,
    }),
  );
  s.scripts.builtin(
    creature('test crane', {
      name: 'a crane',
      bodies: [254],
      hits: [50, 50],
      damage: [1, 2],
      sound: 0x100,
      sounds: { hurt: 0x4da, death: 0 },
    }),
  );
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const law = s.world.services.get('law') as unknown as LawScript;
  const spawn = (kind: string, x: number): Mobile => {
    const made = s.npcs.spawn(kind, { map: 0, x, y: 30, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  return { s, being, law, spawn };
}

describe('the law, as the second pass left it', () => {
  test('harming one of the people the law protects is a crime; a kind that is blue but may be fought freely is not', async () => {
    const { s, being, law, spawn } = await world();
    const thug = s.person(1, 'Thug', 30, 30);
    const hunter = s.person(2, 'Hunter', 40, 30);
    const pilgrim = spawn('testpilgrim', 31);
    const sprite = spawn('testsprite', 41);

    law.harmful(being(hunter), being(sprite));
    assert.equal(hunter.criminal, false, 'a sprite is blue by kind only');
    law.harmful(being(thug), being(pilgrim));
    assert.equal(thug.criminal, true, 'a pilgrim is an innocent');
    // And it stays a crime, blow after blow: the pilgrim did nothing to deserve it.
    assert.equal(s.world.law.notoriety(thug, pilgrim), 1);
  });

  test('one of an innocent kind that attacks someone is fair game to them, and to nobody else', async () => {
    const { s, being, law, spawn } = await world();
    const victim = s.person(1, 'Victim', 30, 30);
    const other = s.person(2, 'Other', 32, 30);
    const pilgrim = spawn('testpilgrim', 31);
    assert.equal(s.world.law.notoriety(victim, pilgrim), 1);
    law.harmful(being(pilgrim), being(victim));
    assert.equal(s.world.law.notoriety(victim, pilgrim), 3, 'it struck first');
    assert.equal(s.world.law.notoriety(other, pilgrim), 1, 'innocent to one it did nothing to');
    law.harmful(being(victim), being(pilgrim));
    assert.equal(victim.criminal, false, 'striking back is no crime');
    // Struck back at, it is still the one who began it: the other way about it stays innocent.
    law.harmful(being(other), being(pilgrim));
    law.harmful(being(pilgrim), being(other));
    assert.equal(s.world.law.notoriety(other, pilgrim), 1, 'it only defended itself');
  });

  test("the heat of battle: a fight with a player, or with a player's pet, and not one with a creature that is nobody's", async () => {
    const { s, being, law, spawn } = await world('aos');
    const owner = s.person(1, 'Owner', 30, 30);
    const fighter = s.person(2, 'Fighter', 32, 30);
    const hunter = s.person(3, 'Hunter', 40, 30);
    const pet = spawn('testcrane', 31);
    s.pets().adopt(being(pet) as never, being(owner));
    const wild = spawn('testcrane', 41);

    law.harmful(being(hunter), being(wild));
    assert.equal(law.heatOfBattle(being(hunter), true), false, 'a monster holds no one back');
    law.harmful(being(fighter), being(pet));
    assert.equal(law.heatOfBattle(being(fighter), true), true, "a player's pet does");
  });

  test("a murderer's penalty is taken from what is their own, not from what a spell lends", async () => {
    const { s, being, law } = await world();
    const red = s.person(1, 'Red', 30, 30, { [MAGERY]: 80 });
    red.shortMurders = 5;
    red.kills = 5;
    // Strength lent for now: none of it is lost, and none of it kept.
    being(red).setStatMod('str', 'buff', 20);
    being(red).recomputeStats();
    assert.equal(being(red).str, 80);
    assert.equal(law.murdererPenalty(being(red)), true);
    assert.equal(being(red).rawStats.str, Math.floor(60 * 0.95));
    assert.equal(being(red).baseSkill('Magery'), 76);
  });
});

describe('the fight before Age of Shadows, as the second pass left it', () => {
  test('a weapon of low quality hits a fifth softer than a plain one', async () => {
    const { s, being } = await world();
    const rules = s.world.services.get('combat-rules') as unknown as Rules;
    const a = s.person(1, 'A', 30, 30, { [SWORDS]: 100, [TACTICS]: 100 });
    const b = s.person(2, 'B', 31, 30);
    const katana = s.world.items.create(KATANA, { kind: 'equipped', parent: a.serial, layer: 1 });
    const blow = (): number => withLuck(0.5, () => rules.blow(being(a), being(b), being(a).weapon));
    const plain = blow();
    s.scripts.thing(katana).set('quality', 'low');
    const low = blow();
    s.scripts.thing(katana).set('quality', 'exceptional');
    const fine = blow();
    assert.ok(low < plain && plain < fine, `${low} ${plain} ${fine}`);
  });

  test("a creature of a group opposed to a slayer's hits its bearer twice as hard", async () => {
    const { s, being, spawn } = await world();
    const rules = s.world.services.get('combat-rules') as unknown as Rules;
    s.scripts.builtin(
      creature('lich', { name: 'a lich', bodies: [24], hits: [100, 100], damage: [20, 20] }),
    );
    await s.scripts.load(null);
    const lich = spawn('lich', 31);
    const a = s.person(1, 'A', 30, 30);
    const katana = s.world.items.create(KATANA, { kind: 'equipped', parent: a.serial, layer: 1 });
    const blow = (): number =>
      withLuck(0.5, () => rules.blow(being(lich), being(a), being(lich).weapon));
    const plain = blow();
    // Repond is the humanoids' slayer, whose group the undead stand opposed to.
    s.scripts.thing(katana).set('slayer', 'repond');
    assert.equal(blow(), plain * 2);
    // What a slayer slays is no enemy answering it.
    s.scripts.thing(katana).set('slayer', 'silver');
    assert.equal(blow(), plain);
  });
});

describe('creatures and things struck, as the second pass left them', () => {
  test("a kind's own sound for a moment is played in place of the one in its row, and none where it says none", async () => {
    const { s, spawn } = await world();
    const crane = spawn('testcrane', 31);
    const watcher = s.person(1, 'W', 30, 30);
    const sounds = (): number[] => s.packets(watcher, 0x54).map((p) => p.readUInt16BE(2));
    s.combat.damage(crane, 5);
    assert.ok(sounds().includes(0x4da), 'its own sound of being hurt');
    assert.ok(!sounds().includes(0x100 + 3), 'not the fourth of its row');
    const before = sounds().length;
    s.combat.kill(crane);
    assert.deepEqual(sounds().slice(before), [], 'it dies without a sound');
  });

  test('a blow at a thing comes with what it is made of, from Age of Shadows on', async () => {
    const { s } = await world('aos');
    const seen: unknown[] = [];
    s.scripts.builtin(
      system('test-beacon', ({ provide }) => {
        provide('test-beacon', {
          struck(_thing: Thing, _by: Being | undefined, amount: number, kinds?: object) {
            seen.push(kinds);
            return amount;
          },
        });
      }),
    );
    await s.scripts.load(null);
    const damageable = s.world.services.get('damageable') as unknown as Damageable;
    const m = s.person(1, 'Hero', 20, 20, { [SWORDS]: 100 });
    const katana = s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    s.scripts.thing(katana).set('damageKinds', { fire: 60 });
    const record = s.world.items.create(0x0fae, { kind: 'world', map: 0, x: 21, y: 20, z: 0 });
    const thing = s.scripts.thing(record);
    damageable.make(thing, { hits: 500, owner: 'test-beacon' });
    assert.equal(s.combat.attackThing(m, record), true);
    withLuck(0.5, () => s.clock.advance(500));
    assert.deepEqual(seen[0], { fire: 60, physical: 40 });
    // Harm from elsewhere says its own kinds, or none.
    damageable.strike(thing, undefined, 10, { cold: 100 });
    damageable.strike(thing, undefined, 10);
    assert.deepEqual(seen.slice(-2), [{ cold: 100 }, undefined]);
  });
});

describe("a lancer's Dismount", () => {
  test('from the saddle a lance may be readied for a Dismount, where no other weapon may', async () => {
    const { s, being } = await world('aos');
    const specials = s.world.services.get('weapon-abilities') as unknown as {
      choose(who: Being, index: number): void;
      chosen(who: Being): string | undefined;
    };
    // A katana that has Dismount too, for one who rides with no lance.
    s.world.content = {
      ...s.world.content,
      weapons: new Map([
        ...s.world.content.weapons,
        [
          KATANA,
          {
            skill: SWORDS,
            damage: [5, 26],
            speed: 58,
            aos: {
              damage: [10, 10],
              speed: 46,
              strength: 25,
              abilities: ['Dismount', 'ArmorIgnore'],
            },
          },
        ],
      ]),
    };
    const rider = (serial: number, graphic: number, layer: number): Mobile => {
      const m = s.person(serial, `R${serial}`, 30 + serial, 30, {
        [FENCING]: 100,
        [SWORDS]: 100,
        [TACTICS]: 100,
      });
      m.mana = m.manaMax = 100;
      s.world.items.create(graphic, { kind: 'equipped', parent: m.serial, layer });
      // In the saddle: a horse, as the client wears it.
      s.world.items.create(0x3ea2, { kind: 'equipped', parent: m.serial, layer: MOUNT_LAYER });
      return m;
    };
    /** Readies Dismount, by whichever number the client has for it. */
    const ready = (m: Mobile): string | undefined => {
      for (let index = 1; index <= 40 && specials.chosen(being(m)) !== 'Dismount'; index++)
        specials.choose(being(m), index);
      return specials.chosen(being(m));
    };
    const lancer = rider(1, LANCE, 2);
    assert.ok(being(lancer).weapon.aos?.abilities?.includes('Dismount'), 'a lance has Dismount');
    assert.equal(ready(lancer), 'Dismount');
    assert.equal(s.clilocs(lancer).includes(1061283), false, 'not told to get down');
    const swordsman = rider(2, KATANA, 1);
    assert.notEqual(ready(swordsman), 'Dismount');
    assert.ok(s.clilocs(swordsman).includes(1061283), 'told they cannot while mounted');
  });
});
