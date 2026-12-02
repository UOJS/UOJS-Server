import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Creature, type Weapon } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { moveMobile } from '../src/world/presence.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_NINJITSU } from '../src/world/spellbook.ts';
import mirrorImage from '../scripts/game/creatures/summoned/mirror-image.ts';
import { ninjaFighting, ninjaHides } from '../scripts/game/creatures/_eastern-fighters.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SWORDS = skill('Swordsmanship'),
  TACTICS = skill('Tactics'),
  NINJITSU = skill('Ninjitsu'),
  HIDING = skill('Hiding'),
  STEALTH = skill('Stealth'),
  MAGERY = skill('Magery'),
  MEDITATION = skill('Meditation');

const KATANA = 0x13ff,
  HEATER = 0x1b76;
const [FOCUS_ATTACK, DEATH_STRIKE, ANIMAL_FORM, KI_ATTACK, SURPRISE_ATTACK, BACKSTAB] = [
  501, 502, 503, 504, 505, 506,
];
const [SHADOWJUMP, MIRROR_IMAGE] = [507, 508];
/** The forms' buttons in the window for a ninja of a hundred: Cancel is the first. */
const FORM_BUTTON = {
  kirin: 2,
  unicorn: 3,
  'bake kitsune': 4,
  'grey wolf': 5,
  llama: 6,
  'forest ostard': 7,
  bullfrog: 8,
  'giant serpent': 9,
  dog: 10,
  cat: 11,
  rat: 12,
  rabbit: 13,
} as const;

interface Moves {
  request(who: Being, id: number): void;
  current(who: Being): number | undefined;
  accuracy(who: Being): number;
  forBlow(a: Being, t: Being): { scalar: number; ignoreArmour: boolean } | undefined;
  propertyBonus(who: Being): number;
  defendMalus(who: Being): number;
  barsWeaponMoves(who: Being): boolean;
  barsSpell(who: Being, spell: number): boolean;
  formOf(who: Being): string | undefined;
  clonesOf(who: Being): number;
  marked(who: Being): boolean;
  deflect(attacker: Being, target: Being): Being | undefined;
}
interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
}
interface CombatRules {
  hitsMs(who: Being): number;
  stamMs(who: Being): number;
  hitChance(attacker: Being, target: Being, weapon: Weapon): number;
}
interface Fame {
  title(who: Being): string;
}

async function world() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  // The mirror image, which a test's world is not given with the bestiary.
  s.scripts.builtin(mirrorImage);
  s.scripts.builtin(
    creature('test ninja', {
      name: 'an elite ninja',
      bodies: [400],
      hits: [100, 100],
      damage: [5, 5],
      int: 100,
      wrestling: 100,
      skills: { Ninjitsu: 100, Hiding: 100, Stealth: 100 },
      abilities: [ninjaFighting()],
      onThink: (self) => ninjaHides(self),
    }),
  );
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
    ]),
    armor: new Map([...s.world.content.armor, [HEATER, 23]]),
  };
  s.world.setEra('se', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const moves = s.world.services.get('moves') as unknown as Moves;
  const combat = s.world.services.get('combat') as unknown as Combat;
  const rules = s.world.services.get('combat-rules') as unknown as CombatRules;
  /** A ninja: the Book of Ninjitsu, a katana unless not, plenty of mana, and the skills said. */
  const ninja = (
    serial: number,
    x: number,
    skills: Record<number, number>,
    armed = true,
  ): Mobile => {
    const m = s.person(serial, `N${serial}`, x, 30, skills);
    m.mana = m.manaMax = 100;
    m.dex = 100;
    s.give(m, BOOK_OF_NINJITSU);
    if (armed) s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    return m;
  };
  /** One swing: wait out the last, attack, let the first blow come, stop. The dice are held at `luck`. */
  const swing = (a: Mobile, b: Mobile, luck = 0): void =>
    withLuck(luck, () => {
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
  /** Casts Animal Form and picks a form from its window. */
  const takeForm = (m: Mobile, button: number): void => {
    withLuck(0, () => {
      s.clock.advance(3000);
      s.magic.cast(m, ANIMAL_FORM);
      s.clock.advance(1000);
    });
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    withLuck(0, () => s.answer(m, serial, open.typeId, button));
  };
  return { s, being, moves, combat, rules, ninja, swing, sneak, takeForm };
}

describe('Ninjitsu, from Samurai Empire on', () => {
  test('Focus Attack: a hand weapon and no shield; a harder blow, likelier hit properties', async () => {
    const { s, being, moves, ninja, swing } = await world();
    const bare = ninja(1, 30, { [NINJITSU]: 100 }, false);
    s.cast(bare, FOCUS_ATTACK);
    assert.ok(s.clilocs(bare).includes(1063097));
    s.world.items.create(HEATER, { kind: 'equipped', parent: bare.serial, layer: 2 });
    s.cast(bare, FOCUS_ATTACK);
    assert.ok(s.clilocs(bare).includes(1063096));
    assert.equal(moves.current(being(bare)), undefined);

    const a = ninja(2, 32, { [NINJITSU]: 100, [SWORDS]: 100, [TACTICS]: 100 });
    const b = s.person(3, 'T', 33, 30);
    b.hits = b.hitsMax = 500;
    s.cast(a, FOCUS_ATTACK);
    assert.ok(s.clilocs(a).includes(1063095));
    const bonus = 10000 / 43636;
    assert.equal(moves.forBlow(being(a), being(b))?.scalar, 1 + bonus);
    assert.equal(moves.propertyBonus(being(a)), 1 + (bonus * 3 + 0.01));
    a.mana = 100;
    swing(a, b);
    assert.equal(a.mana, 80);
    assert.ok(s.clilocs(a).includes(1063098));
    assert.equal(moves.current(being(a)), undefined);
  });

  test('Death Strike: half a blow, then a mark that goes off at five steps, or harder the slower', async () => {
    const { s, being, moves, ninja, swing } = await world();
    const a = ninja(1, 30, { [NINJITSU]: 100, [SWORDS]: 100, [TACTICS]: 100 });
    const b = s.person(2, 'T', 31, 30);
    b.hits = b.hitsMax = 500;
    s.cast(a, DEATH_STRIKE);
    assert.equal(moves.forBlow(being(a), being(b))?.scalar, 0.5);
    swing(a, b);
    assert.ok(s.clilocs(a).includes(1063094));
    assert.ok(s.clilocs(b).includes(1063093));
    assert.equal(a.mana, 70);
    assert.equal(moves.marked(being(b)), true);
    // Five steps: 100 / 30 x 10 = 33, through all armour.
    for (let step = 1; step <= 4; step++) moveMobile(s.world, b, { x: 31, y: 30 + step, z: 0 }, 4);
    let hits = b.hits;
    assert.equal(moves.marked(being(b)), true, 'four steps are not enough');
    moveMobile(s.world, b, { x: 31, y: 35, z: 0 }, 4);
    assert.equal(b.hits, hits - 33);
    assert.equal(moves.marked(being(b)), false);
    // Standing still, five seconds: 100 / 80 x 10 = 12.
    s.cast(a, DEATH_STRIKE);
    moveMobile(s.world, a, { x: 31, y: 34, z: 0 }, 4);
    swing(a, b);
    hits = b.hits;
    s.clock.advance(5100);
    // (A point may have come back of itself in those five seconds.)
    assert.ok([11, 12].includes(hits - b.hits), String(hits - b.hits));
    // At 85, a 30 per cent chance: the dice say no.
    a.skills[NINJITSU] = 850;
    s.cast(a, DEATH_STRIKE);
    swing(a, b, 0.5);
    assert.ok(s.clilocs(a).includes(1070779)); // You missed your opponent with a Death Strike.
  });

  test('Ki Attack: struck within two seconds, harder by a tenth for each tile come', async () => {
    const { s, being, moves, ninja } = await world();
    const a = ninja(1, 30, { [NINJITSU]: 100 });
    const b = s.person(2, 'T', 40, 30);
    s.cast(a, KI_ATTACK);
    assert.ok(s.clilocs(a).includes(1063099));
    s.clock.advance(2100);
    assert.ok(s.clilocs(a).includes(1063102)); // You failed to complete your Ki Attack in time.
    assert.equal(moves.current(being(a)), undefined);
    withLuck(0, () => {
      s.clock.advance(1000);
      s.magic.cast(a, KI_ATTACK);
    });
    moveMobile(s.world, a, { x: 35, y: 30, z: 0 }, 2);
    assert.equal(moves.forBlow(being(a), being(b))?.scalar, 1.5);
    // Not while moving quietly.
    const c = ninja(3, 32, { [NINJITSU]: 100, [HIDING]: 100, [STEALTH]: 100 });
    being(c).hide();
    being(c).sneak(5);
    s.cast(c, KI_ATTACK);
    assert.ok(s.clilocs(c).includes(1063127));
  });

  test('Surprise Attack and Backstab: only moving quietly, paid as the swing begins; the malus, the harder blow, and a miss', async () => {
    const { s, being, moves, ninja, swing, sneak } = await world();
    const skills = {
      [NINJITSU]: 100,
      [SWORDS]: 100,
      [TACTICS]: 100,
      [HIDING]: 100,
      [STEALTH]: 100,
    };
    const a = ninja(1, 30, skills);
    const b = s.person(2, 'T', 31, 30);
    b.hits = b.hitsMax = 500;
    s.cast(a, SURPRISE_ATTACK);
    assert.ok(s.clilocs(a).includes(1063087)); // You must be in stealth mode to use this ability.
    sneak(a);
    s.cast(a, SURPRISE_ATTACK);
    assert.equal(moves.current(being(a)), SURPRISE_ATTACK);
    a.mana = 100;
    swing(a, b);
    assert.equal(a.mana, 80);
    assert.ok(s.clilocs(a).includes(1063129));
    assert.equal(being(a).hidden, false);
    // 1000 / 60 = 16 off the target's Defense Chance Increase, for eight seconds.
    assert.equal(moves.defendMalus(being(b)), 16);
    s.clock.advance(8100);
    assert.equal(moves.defendMalus(being(b)), 0);
    assert.ok(s.clilocs(b).includes(1063131));

    // Backstab: a hundredth and 100 / 360 more.
    sneak(a);
    s.cast(a, BACKSTAB);
    assert.equal(moves.forBlow(being(a), being(b))?.scalar, 1 + 100 / 360);
    swing(a, b);
    assert.ok(s.clilocs(a).includes(1063090));
    // A miss: 1063161, and revealed.
    sneak(a);
    s.cast(a, BACKSTAB);
    a.skills[SWORDS] = 0;
    swing(a, b, 0.999);
    assert.ok(s.clilocs(a).includes(1063161));
    assert.equal(moves.current(being(a)), undefined);
  });

  test("Animal Form: the window, a rabbit's body and stealth; nothing else cast, no moves, some skills barred; cast again it ends", async () => {
    const { s, being, moves, ninja, takeForm } = await world();
    const a = ninja(1, 30, { [NINJITSU]: 100, [STEALTH]: 50, [MAGERY]: 100 });
    takeForm(a, FORM_BUTTON.rabbit);
    assert.equal(moves.formOf(being(a)), 'rabbit');
    assert.equal(a.body, 0xcd);
    assert.ok(a.hue >= 0x8fd && a.hue <= 0x90e);
    assert.equal(being(a).skill('Stealth'), 70);
    // No spell but the three, no move, no weapon move.
    assert.equal(moves.barsSpell(being(a), 5), true);
    assert.equal(moves.barsSpell(being(a), SHADOWJUMP), false);
    s.clock.advance(3000);
    s.magic.cast(a, 5);
    assert.ok(s.clilocs(a).includes(1061091));
    assert.equal(moves.barsWeaponMoves(being(a)), true);
    s.cast(a, FOCUS_ATTACK);
    assert.ok(s.clilocs(a).includes(1063024));
    // Meditation, among others, cannot be used.
    a.skills[MEDITATION] = 500;
    s.clock.advance(11_000);
    s.skills.use(a, MEDITATION);
    assert.ok(s.told(a).includes('You cannot use that skill in this form.'));
    // Cast again, the form ends and the body is their own.
    withLuck(0, () => {
      s.clock.advance(3000);
      s.magic.cast(a, ANIMAL_FORM);
      s.clock.advance(1000);
    });
    assert.equal(moves.formOf(being(a)), undefined);
    assert.equal(a.body, 400);
    assert.equal(being(a).skill('Stealth'), 50);
  });

  test("the forms' gifts: speed, hit points and accuracy, mending, stamina, poison shrugged off and given", async () => {
    const { s, being, moves, rules, ninja, takeForm, swing } = await world();
    const a = ninja(1, 30, { [NINJITSU]: 100, [SWORDS]: 100, [TACTICS]: 100 });
    const hitsMax = a.hitsMax;
    const hitsMs = rules.hitsMs(being(a));
    const stamMs = rules.stamMs(being(a));
    takeForm(a, FORM_BUTTON['grey wolf']);
    assert.equal(moves.formOf(being(a)), 'grey wolf');
    assert.equal(being(a).speed, 'mount');
    assert.equal(a.hitsMax, hitsMax + 20);
    assert.equal(moves.accuracy(being(a)), 20);
    withLuck(0, () => {
      s.clock.advance(3000);
      s.magic.cast(a, ANIMAL_FORM);
      s.clock.advance(1000);
    });
    assert.equal(moves.formOf(being(a)), undefined);
    assert.equal(being(a).speed, 'normal');
    assert.equal(a.hitsMax, hitsMax);
    takeForm(a, FORM_BUTTON.kirin);
    assert.ok(rules.stamMs(being(a)) < stamMs);
    end(a);
    // The dog: a tenth of a point a second for each three of Ninjitsu (1000 / 30 = 33).
    takeForm(a, FORM_BUTTON.dog);
    assert.ok(rules.hitsMs(being(a)) < hitsMs);
    assert.equal(
      being(a).data['laid animal form'] &&
        (being(a).data['laid animal form'] as Record<string, number>)['regenHitsBonus'],
      33,
    );
    end(a);
    // The unicorn shrugs off poison at its next bite.
    takeForm(a, FORM_BUTTON.unicorn);
    being(a).poison(2);
    s.clock.advance(6000);
    assert.equal(being(a).poisoned, false);
    assert.ok(s.clilocs(a).includes(1053092));
    end(a);
    // The giant serpent's blows give lesser poison; whoever strikes the bullfrog is given regular.
    const b = s.person(2, 'T', 31, 30, { [SWORDS]: 100 });
    b.hits = b.hitsMax = 500;
    s.world.items.create(KATANA, { kind: 'equipped', parent: b.serial, layer: 1 });
    takeForm(a, FORM_BUTTON['giant serpent']);
    swing(a, b);
    assert.equal(being(b).poisonLevel, 0);
    being(b).cure();
    end(a);
    takeForm(a, FORM_BUTTON.bullfrog);
    swing(b, a);
    assert.equal(being(b).poisonLevel, 1);

    function end(m: Mobile): void {
      withLuck(0, () => {
        s.clock.advance(3000);
        s.magic.cast(m, ANIMAL_FORM);
        s.clock.advance(1000);
      });
      assert.equal(moves.formOf(being(m)), undefined);
    }
  });

  test('a form ends with death, with another body, and below the Ninjitsu it takes; cast on the move it takes the last form without asking', async () => {
    const { s, being, moves, ninja, takeForm } = await world();
    const a = ninja(1, 30, { [NINJITSU]: 100 });
    takeForm(a, FORM_BUTTON.cat);
    a.skills[NINJITSU] = 300;
    s.clock.advance(1100);
    assert.equal(moves.formOf(being(a)), undefined);
    assert.equal(a.body, 400);
    a.skills[NINJITSU] = 1000;
    // On the move: the cat again, no window.
    const windows = a.gumps.size;
    withLuck(0, () => {
      s.clock.advance(3000);
      s.magic.cast(a, ANIMAL_FORM);
      moveMobile(s.world, a, { x: 31, y: 30, z: 0 }, 2);
      a.movingUntil = Number.MAX_SAFE_INTEGER;
      s.clock.advance(1000);
    });
    assert.equal(a.gumps.size, windows);
    assert.equal(moves.formOf(being(a)), 'cat');
    a.movingUntil = 0;
    s.combat.kill(a);
    s.clock.advance(1100);
    assert.equal(moves.formOf(being(a)), undefined);
    // Too little skill for a form: said, and nothing taken.
    const low = ninja(2, 34, { [NINJITSU]: 30 });
    takeForm(low, 2); // The first form it is offered is the rat (20).
    assert.equal(moves.formOf(being(low)), 'rat');
  });

  test('Mirror Image: a clone of the ninja that follows, takes a blow meant for them, and is gone', async () => {
    const { s, being, moves, ninja } = await world();
    const a = ninja(1, 30, { [NINJITSU]: 100 });
    withLuck(0, () => {
      s.clock.advance(3000);
      s.magic.cast(a, MIRROR_IMAGE);
      s.clock.advance(1600);
    });
    assert.ok(s.clilocs(a).includes(1063134));
    assert.equal(moves.clonesOf(being(a)), 1);
    const clone = s.creatureNear(a, 2);
    assert.ok(clone);
    assert.equal(clone.name, a.name);
    assert.equal(clone.body, a.body);
    assert.equal(being(clone).masterSerial, a.serial);
    // A hundred Ninjitsu: two thirds of the blows that land.
    const b = s.person(2, 'T', 31, 30);
    assert.equal(
      withLuck(0.7, () => moves.deflect(being(b), being(a))),
      undefined,
    );
    const turned = withLuck(0.5, () => moves.deflect(being(b), being(a)));
    assert.ok(turned?.is(being(clone)));
    assert.ok(s.clilocs(b).includes(1063141));
    assert.ok(s.clilocs(a).includes(1063140));
    // Hurt, it is gone.
    being(clone).damage(1, being(b));
    assert.equal(moves.clonesOf(being(a)), 0);
    // Not mounted, and a place for it.
    // Five places for followers, as game/creatures/pets.ts has it unless staff say otherwise.
    const followers = 5;
    for (let i = 0; i < followers; i++)
      withLuck(0, () => {
        a.mana = 100;
        s.clock.advance(3000);
        s.magic.cast(a, MIRROR_IMAGE);
        s.clock.advance(1600);
      });
    assert.equal(moves.clonesOf(being(a)), followers);
    s.clock.advance(3000);
    s.magic.cast(a, MIRROR_IMAGE);
    assert.ok(
      s.told(a).includes('You cannot summon a mirror image because you have too many followers.'),
    );
    // And gone at their time: 30 + 1000 / 40 seconds.
    s.clock.advance(56_000);
    assert.equal(moves.clonesOf(being(a)), 0);
  });

  test('Shadowjump: only moving quietly; a spot within eleven tiles, unseen, and Stealth tried again', async () => {
    const { s, being, ninja, sneak } = await world();
    const a = ninja(1, 30, { [NINJITSU]: 100, [HIDING]: 100, [STEALTH]: 100 });
    s.clock.advance(3000);
    s.magic.cast(a, SHADOWJUMP);
    assert.ok(s.told(a).includes('You must be in stealth mode to use this ability.'));
    sneak(a);
    const mana = a.mana;
    withLuck(0, () => s.cast(a, SHADOWJUMP, { x: 42, y: 30 }));
    assert.ok(s.told(a).includes('That is too far away.'));
    assert.equal(a.x, 30);
    s.clock.advance(2000);
    withLuck(0, () => s.cast(a, SHADOWJUMP, { x: 38, y: 33 }));
    assert.deepEqual([a.x, a.y], [38, 33]);
    assert.equal(being(a).hidden, true, 'still unseen');
    assert.ok(being(a).stealthSteps > 0, 'moving quietly again');
    assert.ok(a.mana <= mana - 15 + 1);
  });

  test("a ninja's skill title: Shinobi and Ka-ge above Grandmaster", async () => {
    const { s, being } = await world();
    const fame = s.world.services.get('fame') as unknown as Fame;
    const a = s.person(1, 'Kage', 30, 30, { [NINJITSU]: 110 });
    assert.match(fame.title(being(a)), /Shinobi Ninja$/);
    a.skills[NINJITSU] = 1200;
    assert.match(fame.title(being(a)), /Ka-ge Ninja$/);
  });

  test('a creature that fights as a ninja readies its moves, and hides out of a fight', async () => {
    const { s, being, moves } = await world();
    const p = s.person(1, 'P', 30, 30);
    p.hits = p.hitsMax = 500;
    const elite = s.npcs.spawn('testninja', { map: 0, x: 31, y: 30, z: 0 });
    assert.ok(elite);
    elite.mana = elite.manaMax = 100;
    // Out of a fight it hides, and moves quietly.
    withLuck(0, () => s.clock.advance(1500));
    assert.equal(being(elite).hidden, true);
    assert.ok(being(elite).stealthSteps > 0);
    // Its way of fighting, asked with dice of the test's own: one in twenty to act, not a Mirror Image, and unseen,
    // Surprise Attack below a half and Backstab above.
    const think = (rolls: number[]): void => {
      const real = Math.random;
      let at = 0;
      Math.random = () => rolls[Math.min(at++, rolls.length - 1)] ?? 0.99;
      try {
        ninjaFighting().think?.(being(elite) as Creature, being(p));
      } finally {
        Math.random = real;
      }
    };
    think([0, 0.5, 0.9, 0.99]);
    assert.equal(moves.current(being(elite)), BACKSTAB);
    // Not again until fifteen seconds have passed (for a ninja of 85 and more).
    moves.request(being(elite), BACKSTAB);
    think([0, 0.5, 0.1, 0.99]);
    assert.equal(moves.current(being(elite)), undefined);
    // (Its own thinking meanwhile held to dice that do nothing.)
    withLuck(0.99, () => s.clock.advance(15_100));
    think([0, 0.5, 0.1, 0.99]);
    assert.equal(moves.current(being(elite)), SURPRISE_ATTACK);
    // In plain sight: Focus Attack, Ki Attack or Death Strike, at random.
    moves.request(being(elite), SURPRISE_ATTACK);
    being(elite).reveal();
    // (Its own thinking meanwhile held to dice that do nothing.)
    withLuck(0.99, () => s.clock.advance(15_100));
    think([0, 0.5, 0.99, 0.99]);
    assert.equal(moves.current(being(elite)), DEATH_STRIKE);
    // One time in twenty, a Mirror Image.
    moves.request(being(elite), DEATH_STRIKE);
    // (Its own thinking meanwhile held to dice that do nothing.)
    withLuck(0.99, () => s.clock.advance(15_100));
    think([0, 0, 0.99]);
    withLuck(0.99, () => s.clock.advance(1600));
    assert.equal(moves.clonesOf(being(elite)), 1);
  });
});
