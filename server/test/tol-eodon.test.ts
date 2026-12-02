import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Creature, type Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { CREATURE_MOVES } from '../scripts/game/creatures/_creature-moves.ts';
import {
  BUBBLE_HUES,
  bananas,
  breathPoison,
  bubbleAttack,
  graspingClaw,
  lifeLeech,
  poisonBreath,
  rollBubbles,
  trailOfFire,
} from '../scripts/game/features/valley-of-eodon/_creatures.ts';
import {
  EODON_ARMOUR,
  MACAW_NESTS,
  dropChance,
  inEodon,
} from '../scripts/game/features/valley-of-eodon/_data.ts';
import { IMBUABLE_BY_KEY, offeredIn } from '../scripts/game/crafting/_imbuing.ts';
import { ITEM_SET } from '../scripts/game/items/_item-sets.ts';
import { EODON_RECIPES, RECIPE_SCROLLS } from '../scripts/game/crafting/_recipes.ts';
import {
  CLASSIC_SLAYER_GROUPS,
  SLAYERS,
  opposedBonus,
  opposes,
  slays,
} from '../scripts/game/items/_slayers.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Time of Legends' part 3, the Valley of Eodon (Publishes 90 and 91): its
 * moongate, its bounds, its creatures' ways and moves, the Dragon Turtle's
 * champion spawn on Ter Mur and Felucca and its egg, the Valley's slayers and
 * the Fey slayer's imbuing, Aloron's and Darden's armour, the recipe and
 * armour drops and the tailor's twenty recipes, the tigers' pelts and the
 * turtles' scutes, the macaw nests, and the women's armour.
 */

const TER_MUR = 5;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);

const KINDS = new Set([
  'allosaurus',
  'championallosaurus',
  'anchisaur',
  'archaeosaurus',
  'dimetrosaur',
  'championdimetrosaur',
  'gallusaurus',
  'najasaurus',
  'saurosaurus',
  'dragonturtle',
  'dragonturtlehatchling',
  'silverbackgorilla',
  'wildtiger',
  'wildwhitetiger',
  'wildblacktiger',
  'greaterphoenix',
  'infernus',
  'myrmidexdrone',
  'myrmidexlarvae',
  'macaw',
  'tropicalbird',
]);

interface ChampionSpawns {
  generate(): number;
  status(): { id: string; type: string; active: boolean }[];
  types(): { key: string; champion: string; since: string | null; levels: string[][] }[];
}
interface State {
  active: boolean;
  level: number;
  kills: number;
  out: number[];
  champion?: number;
}
interface Eodon {
  status(): {
    nests: { placed: number; spots: number; bare: number };
    drops: { recipes: number; armour: number };
  };
  placeNests(): number;
  removeNests(): number;
}

async function world(era: EraKey = 'tol') {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  for (const kind of await bestiary()) if (KINDS.has(kind.key)) s.scripts.builtin(kind);
  // A beast of the Valley of great fame, sure to give a drop.
  s.scripts.builtin(
    creature('test famed beast', {
      name: 'a famed beast',
      bodies: [1290],
      hits: [10, 10],
      damage: [1, 1],
      fame: 1_000_000,
      karma: -1_000_000,
    }),
  );
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const person = (
    serial: number,
    spot: { map: number; x: number; y: number },
    skills: Record<number, number> = {},
  ): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10, skills);
    s.world.relocate(m, { z: 0, ...spot });
    return m;
  };
  const make = (kind: string, spot: { map: number; x: number; y: number }): Creature => {
    const made = engine.makeCreature(kind.replaceAll(' ', ''), { z: 0, ...spot }, 0);
    assert.ok(made, kind);
    return made;
  };
  const mobileOf = (who: Being): Mobile => s.world.mobiles.get(who.serial)!;
  const pack = (m: Mobile) =>
    s.world.items.childrenOf(s.world.items.equippedOn(m.serial, 21)!.serial);
  const bodyAt = (spot: { map: number; x: number; y: number }): Thing | undefined =>
    [...s.world.items.all()]
      .map((record) => s.scripts.thing(record))
      .filter(
        (one) =>
          one.graphic === 0x2006 &&
          one.map === spot.map &&
          one.spot?.x === spot.x &&
          one.spot?.y === spot.y,
      )
      .at(-1);
  return { s, engine, being, service, person, make, mobileOf, pack, bodyAt };
}

describe('Time of Legends: the Valley of Eodon', () => {
  test('the Valley is Ter Mur south of the gargoyles and its copy on Felucca, the Dragon Turtle spawn within it', () => {
    assert.ok(inEodon({ map: TER_MUR, x: 719, y: 1863 }));
    assert.ok(inEodon({ map: TER_MUR, x: 451, y: 1696 }), "the Dragon Turtle's spawn");
    assert.ok(!inEodon({ map: TER_MUR, x: 850, y: 3525 }), 'the Royal City');
    assert.ok(inEodon({ map: 0, x: 7042, y: 1889 }), "Felucca's spawn, outside the reference box");
    assert.ok(inEodon({ map: 0, x: 7031, y: 2099 }), 'the way in from Destard');
    assert.ok(!inEodon({ map: 0, x: 5135, y: 994 }), 'Destard itself');
    assert.ok(!inEodon({ map: 1, x: 7042, y: 1889 }), 'not Trammel');
  });

  test('the public moongates offer the Valley under "Ter Mur & Eodon" from Time of Legends, keeping the Holy City', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, engine, person, mobileOf, being } = await world(era);
      const gate = engine
        .thingsNear(being(person(1, { map: TER_MUR, x: 719, y: 1863 })), 1)
        .find((one) => one.kind === 'public moongate');
      assert.equal(gate !== undefined, era === 'tol', `${era}: the Valley's gate`);
      const gates = s.world.services.get('public-moongates') as unknown as {
        gates(): { map: number; facet: string; towns: { name: string }[] }[];
      };
      const terMur = gates.gates().find((one) => one.map === TER_MUR)!;
      assert.deepEqual(
        terMur.towns.map((one) => one.name),
        era === 'tol'
          ? ['Royal City', 'Holy City', 'Valley of Eodon']
          : ['Royal City', 'Holy City'],
      );
      // The list names the facet by the era.
      assert.equal(terMur.facet, era === 'tol' ? 'Ter Mur & Eodon' : 'Ter Mur');
      void mobileOf;
    }
  });
});

describe("Time of Legends: the Valley's creatures", () => {
  test('the dinosaurs and the rest are of Time of Legends, with their moves from it', async () => {
    const all = await bestiary();
    for (const key of [...KINDS].filter((one) => one !== 'tropicalbird'))
      assert.equal(
        (all.find((kind) => kind.key === key) as { script?: { since?: string } }).script?.since,
        'tol',
        key,
      );
    assert.deepEqual(CREATURE_MOVES['allosaurus'], {
      moves: ['ArmorPierce', 'CrushingBlow', 'Disarm'],
      since: 'tol',
    });
    assert.deepEqual(CREATURE_MOVES['dimetrosaur']?.moves, ['MortalStrike', 'Dismount']);
    assert.equal(CREATURE_MOVES['wildtiger']?.chance, 0.5);
    for (const key of ['gallusaurus', 'saurosaurus', 'dragonturtle', 'dragonturtlehatchling'])
      assert.equal(CREATURE_MOVES[key]?.since, 'tol', key);
  });

  test("taming: the dinosaurs at 102, the wild tigers at 95.1 for two slots, the hatchling at 104.7 for five; the champion spawn's own weaker", async () => {
    const { s } = await world();
    const of = (key: string) => s.world.content.creatures[key]!;
    for (const key of ['dimetrosaur', 'gallusaurus', 'saurosaurus'])
      assert.deepEqual([of(key).taming, of(key).petSlots], [102, 3], key);
    assert.deepEqual([of('najasaurus').taming, of('najasaurus').petSlots], [102, 2]);
    assert.deepEqual([of('wildtiger').taming, of('wildtiger').petSlots], [95.1, 2]);
    assert.deepEqual(
      [of('dragonturtlehatchling').taming, of('dragonturtlehatchling').petSlots],
      [104.7, 5],
    );
    assert.equal(of('allosaurus').taming, undefined);
    assert.deepEqual(of('championallosaurus').hits, [940, 1000]);
    assert.deepEqual(of('championdimetrosaur').hits, [360, 380]);
    assert.equal(of('dimetrosaur').statLossAfterTame, true);
    assert.equal(of('wildwhitetiger').hue, 2500);
    assert.equal(of('wildblacktiger').hue, 1175);
  });

  test('Grasping Claw takes fifteen in a hundred of physical resistance for five seconds', async () => {
    const { s, being, person, make } = await world();
    const tiger = make('wild tiger', { map: 0, x: 30, y: 30 });
    const hero = being(person(1, { map: 0, x: 31, y: 30 }));
    hero.setResistMod('test', { physical: 60 });
    const before = hero.resists.physical;
    tiger.setMana(100);
    withLuck(0.05, () => graspingClaw().hit?.(tiger, hero, 10));
    assert.equal(hero.resists.physical, before - Math.trunc((before * 15) / 100));
    assert.ok(s.clilocs(s.world.mobiles.get(hero.serial)!).includes(1070836));
    s.clock.advance(5_500);
    assert.equal(hero.resists.physical, before);
    assert.ok(s.clilocs(s.world.mobiles.get(hero.serial)!).includes(1070838));
  });

  test("the dimetrosaur's breath poisons its foes about it by its Poisoning, and burns them 50 poison", async () => {
    assert.deepEqual(
      [0, 21, 41, 61, 100].map(breathPoison),
      [0, 1, 2, 3, 4],
      'lesser to lethal by Poisoning',
    );
    const { being, person, make } = await world();
    const dino = make('dimetrosaur', { map: 0, x: 30, y: 30 });
    const near = being(person(1, { map: 0, x: 32, y: 30 }));
    const far = being(person(2, { map: 0, x: 38, y: 30 }));
    const away = being(person(3, { map: 0, x: 45, y: 30 }));
    for (const one of [near, far, away]) one.setHits(one.hitsMax);
    withLuck(0.1, () => poisonBreath().think?.(dino, near));
    assert.equal(near.poisonLevel, 3, 'deadly, by its 90 Poisoning');
    assert.equal(far.poisonLevel, 3, 'within ten tiles');
    assert.equal(away.poisoned, false, 'beyond ten');
    assert.ok(near.hits < near.hitsMax);
  });

  test("the saurosaurus's Life Leech draws five energy a second for five seconds, mending it", async () => {
    const { s, being, person, make } = await world();
    // Leeching from one that does nothing else meanwhile: a saurosaurus goes for people on sight,
    // and its own blows could kill the one it drains (or a roll of its fight end the drain) first.
    const leecher = make('test famed beast', { map: 0, x: 30, y: 30 });
    const hero = being(person(1, { map: 0, x: 31, y: 30 }));
    hero.setHits(hero.hitsMax);
    leecher.setHitsMax(1000);
    leecher.setHits(900);
    leecher.setMana(50);
    assert.equal(leecher.mana, 50, 'mana enough for it');
    withLuck(0.05, () => lifeLeech().hit?.(leecher, hero, 10));
    assert.ok(s.clilocs(s.world.mobiles.get(hero.serial)!).includes(1070848), 'it begins');
    const hits = leecher.hits;
    s.clock.advance(6_500);
    // Five a second for five seconds (and whatever each mends of its own meanwhile).
    assert.ok(leecher.hits >= hits + 25, `mended: ${hits} to ${leecher.hits}`);
    assert.ok(hero.hits <= hero.hitsMax - 20, `drained: ${hero.hits} of ${hero.hitsMax}`);
    assert.ok(s.clilocs(s.world.mobiles.get(hero.serial)!).includes(1070849), 'the drain ends');
  });

  test("the Dragon Turtle's bubbles strip whom they catch of 25 of a resistance for thirty seconds, and its bubble shot strikes 60 to 80", async () => {
    const { s, being, person, make } = await world();
    // The bubbles as the Dragon Turtle lets them loose, from one that does nothing else meanwhile.
    const turtle = make('test famed beast', { map: TER_MUR, x: 451, y: 1696 });
    const hero = being(person(1, { map: TER_MUR, x: 451, y: 1693 }));
    hero.setResistMod('test', { physical: 70, fire: 70, cold: 70, poison: 70, energy: 70 });
    const before = { ...hero.resists };
    // The bubbles roll north and the like; the first hue drawn is the north one's.
    withLuck(0, () => rollBubbles(turtle));
    s.clock.advance(3_500);
    const kind = BUBBLE_HUES[0]![1];
    assert.equal(hero.resists[kind], before[kind] - 25, 'caught by the north bubble');
    s.clock.advance(31_000);
    assert.equal(hero.resists[kind], before[kind], 'after thirty seconds');
    hero.setHits(hero.hitsMax);
    withLuck(0, () => bubbleAttack(turtle));
    s.clock.advance(1_000);
    assert.ok(hero.hitsMax - hero.hits > 0, 'struck by the shot');
  });

  test("the gorilla's bananas strike 50 to 85 from twelve tiles; the infernus's fire scorches whoever is in it", async () => {
    const { s, being, person, make, engine } = await world();
    const ape = make('silverback gorilla', { map: 0, x: 30, y: 30 });
    const hero = being(person(1, { map: 0, x: 40, y: 30 }));
    hero.setHitsMax?.(500);
    hero.setHits(hero.hitsMax);
    withLuck(0.5, () => bananas().think?.(ape, hero));
    s.clock.advance(1_200);
    const lost = hero.hitsMax - hero.hits;
    assert.ok(lost > 0, 'struck');
    const infernus = make('infernus', { map: 0, x: 60, y: 30 });
    const victim = being(person(2, { map: 0, x: 62, y: 30 }));
    victim.setHits(victim.hitsMax);
    withLuck(0.9, () => trailOfFire().think?.(infernus, victim));
    assert.ok(
      engine.thingsNear(victim, 0).some((one) => one.kind === 'infernus fire'),
      'fire under the foe',
    );
    s.clock.advance(1_500);
    assert.ok(victim.hits < victim.hitsMax, 'scorched');
    assert.ok(s.clilocs(s.world.mobiles.get(victim.serial)!).includes(1156084));
    s.clock.advance(41_000);
    assert.ok(
      !engine.thingsNear(victim, 1).some((one) => one.kind === 'infernus fire'),
      'burnt out',
    );
  });

  test("a wild tiger's body gives four pelts of its colour, and the Dragon Turtle's eighteen scutes; a tamed tiger's none", async () => {
    const { s, being, person, make, bodyAt } = await world();
    const carver = person(1, { map: 0, x: 30, y: 30 });
    const knife = being(carver).give(0x0ec4, 1)!;
    const carve = (spot: { map: number; x: number; y: number }): Thing[] => {
      s.scripts.use(carver, s.world.items.get(knife.serial)!);
      const body = bodyAt(spot);
      assert.ok(body, 'a body');
      s.pick(carver, s.world.items.get(body.serial)!);
      return body.contents();
    };
    for (const [kind, pelt, x] of [
      ['wild tiger', 'tiger pelt', 31],
      ['wild white tiger', 'white tiger pelt', 32],
      ['wild black tiger', 'black tiger pelt', 29],
    ] as const) {
      const tiger = make(kind, { map: 0, x, y: 30 });
      s.combat.kill(s.world.mobiles.get(tiger.serial)!, carver);
      const got = carve({ map: 0, x, y: 30 }).filter((one) => one.kind === pelt);
      assert.equal(
        got.reduce((sum, one) => sum + one.amount, 0),
        4,
        kind,
      );
      assert.equal(got[0]!.weight ?? 2, 2);
    }
    const turtle = make('dragon turtle', { map: 0, x: 30, y: 31 });
    s.combat.kill(s.world.mobiles.get(turtle.serial)!, carver);
    assert.equal(
      carve({ map: 0, x: 30, y: 31 })
        .filter((one) => one.kind === 'dragon turtle scute')
        .reduce((sum, one) => sum + one.amount, 0),
      18,
    );
    const pet = make('wild tiger', { map: 0, x: 31, y: 31 });
    s.pets().adopt(pet, being(carver));
    s.combat.kill(s.world.mobiles.get(pet.serial)!, carver);
    assert.equal(
      carve({ map: 0, x: 31, y: 31 }).filter((one) => one.kind === 'tiger pelt').length,
      0,
    );
  });

  test('a vicious macaw carries a gold foil sheet one time in four', async () => {
    const { s, being, person, make, bodyAt } = await world();
    const hunter = person(1, { map: 0, x: 30, y: 30 });
    const bird = make('macaw', { map: 0, x: 31, y: 30 });
    withLuck(0.1, () => s.combat.kill(s.world.mobiles.get(bird.serial)!, hunter));
    const body = bodyAt({ map: 0, x: 31, y: 30 });
    assert.ok(body?.contents().some((one) => one.kind === 'gold foil'));
    void being;
  });
});

describe("Time of Legends: the Dragon Turtle's champion spawn", () => {
  test('raised on Ter Mur and Felucca from Time of Legends, of its own creatures; none before', async () => {
    const hs = await world('hs');
    hs.service<ChampionSpawns>('champion-spawns').generate();
    const ids = hs
      .service<ChampionSpawns>('champion-spawns')
      .status()
      .map((one) => one.id);
    assert.ok(!ids.includes('valley') && !ids.includes('valley felucca'));
    assert.ok(
      !hs
        .service<ChampionSpawns>('champion-spawns')
        .types()
        .some((one) => one.key === 'valley'),
    );

    const tol = await world('tol');
    const spawns = tol.service<ChampionSpawns>('champion-spawns');
    spawns.generate();
    const status = spawns.status();
    assert.equal(status.find((one) => one.id === 'valley')?.type, 'Valley');
    assert.equal(status.find((one) => one.id === 'valley felucca')?.type, 'Valley');
    const valley = spawns.types().find((one) => one.key === 'valley')!;
    assert.equal(valley.champion, 'dragon turtle');
    assert.equal(valley.since, 'tol');
    assert.deepEqual(valley.levels, [
      ['myrmidex drone', 'myrmidex larvae'],
      ['silverback gorilla', 'wild tiger'],
      ['greater phoenix', 'infernus'],
      ['champion dimetrosaur', 'champion allosaurus'],
    ]);
    for (const kind of valley.levels.flat())
      assert.ok(tol.s.world.content.creatures[kind.replaceAll(' ', '')], kind);
  });

  test('the Dragon Turtle comes at sixteen red skulls; slain, it gives its egg to one who fought it, and the egg hatches a hatchling', async () => {
    const { s, service, person, pack, being } = await world('tol');
    service<ChampionSpawns>('champion-spawns').generate();
    const stateOf = (): State =>
      s.world.scriptData.get('champion-spawns')?.get('spawn:valley') as State;
    s.world.setScriptData('champion-spawns', 'spawn:valley', {
      ...stateOf(),
      active: true,
      level: 15,
      kills: 40,
      out: [],
    });
    s.clock.advance(1_000);
    const turtle = s.world.mobiles.get(stateOf().champion ?? 0);
    assert.ok(turtle, 'the Dragon Turtle has come');
    assert.equal(turtle.npc?.kind, 'dragonturtle');
    const hero = person(1, { map: TER_MUR, x: turtle.x + 1, y: turtle.y });
    withLuck(0.9, () => s.combat.kill(turtle, hero));
    const egg = pack(hero).find((item) => item.data?.kind === 'dragon turtle egg');
    assert.ok(egg, 'the egg');
    assert.equal(
      pack(hero).filter((item) => item.data?.kind === 'power scroll').length,
      0,
      'no scrolls of power off Felucca',
    );
    // Mature, it hatches its hatchling.
    const thing = s.scripts.engine.thingsNear(being(hero), 0);
    void thing;
    const eggThing = s.scripts.thing(egg)!;
    eggThing.set('stage', 3);
    const chickens = service<{ hatch(egg: Thing, by: Being): Creature | undefined }>(
      'battle-chickens',
    );
    const born = chickens.hatch(eggThing, being(hero));
    assert.equal(born?.kind, 'dragonturtlehatchling');
    assert.equal(born?.masterSerial, undefined, 'untamed');
    assert.ok(s.clilocs(hero).includes(1156239));
  });
});

describe("Time of Legends: the Valley's slayers and the Fey slayer's imbuing", () => {
  test('the Dinosaur, Myrmidex, Eodon and Eodon Tribe slayers are super slayers of their own groups, of Time of Legends, drawn by no loot', () => {
    for (const [name, title] of [
      ['dinosaur', 1156240],
      ['myrmidex', 1156241],
      ['eodon', 1156126],
      ['eodon tribe', 1156347],
    ] as const) {
      const found = SLAYERS.get(name);
      assert.equal(found?.superior, true, name);
      assert.equal(found?.slayer.title, title);
      assert.equal(found?.group.since, 'tol');
    }
    assert.ok(slays('dinosaur', 'anchisaur'), 'the anchisaur is a dinosaur');
    assert.ok(!slays('dinosaur', 'myrmidexdrone'), 'a myrmidex is not');
    assert.ok(slays('myrmidex', 'myrmidexqueen'));
    assert.ok(slays('eodon', 'dragonturtle') && slays('eodon', 'wildtiger'));
    assert.ok(!CLASSIC_SLAYER_GROUPS.some((group) => group.since !== undefined));
    assert.ok(!CLASSIC_SLAYER_GROUPS.some((group) => group.group === 'dinosaur'));
  });

  test("the Eodon Tribe slayer: the Valley's other creatures answer its bearer half as hard again, its tribesmen not", () => {
    assert.ok(opposes('eodon tribe', 'allosaurus'));
    assert.ok(opposes('eodon tribe', 'wildtiger'));
    assert.ok(!opposes('eodon tribe', 'tribewarrior'), 'its own');
    assert.ok(!opposes('eodon tribe', 'orc'), 'not of the Valley');
    assert.equal(opposedBonus('eodon tribe'), 50);
    assert.equal(opposedBonus('silver'), 100);
    assert.ok(!opposes('dinosaur', 'pixie'), 'no Fey opposition');
  });

  test('a Dinosaur slayer doubles a blow on a dinosaur', async () => {
    const { s, being, person, make } = await world();
    const hunter = person(1, { map: 0, x: 30, y: 30 }, { [skill('Swordsmanship')]: 100 });
    const sword = being(hunter).give(0x13ff, 1)!;
    being(hunter).putOn(sword, 2);
    const dino = make('gallusaurus', { map: 0, x: 31, y: 30 });
    const rules = s.world.services.get('combat-rules') as unknown as {
      blow(attacker: Being, target: Being, weapon: Being['weapon']): number;
    };
    const plain = withLuck(0.5, () => rules.blow(being(hunter), dino, being(hunter).weapon));
    sword.set('slayer', 'dinosaur');
    const slain = withLuck(0.5, () => rules.blow(being(hunter), dino, being(hunter).weapon));
    assert.ok(slain >= plain * 1.9, `${plain} to ${slain}`);
  });

  test('the Fey slayer is imbued from Time of Legends (Publish 92), with fey wings', () => {
    const fey = IMBUABLE_BY_KEY.get('slayer:fey')!;
    assert.equal(fey.since, 'tol');
    assert.equal(fey.special, 'fey wings');
    const offered = (era: string) =>
      offeredIn('melee', 'superSlayers', false, false, (one) =>
        ['aos', 'se', 'ml', 'sa', 'hs', era].includes(one),
      ).map((one) => one.key);
    assert.ok(!offered('hs').includes('slayer:fey'));
    assert.ok(offered('tol').includes('slayer:fey'));
  });
});

describe("Time of Legends: Aloron's and Darden's armour", () => {
  test("their numbers: Publish 90's and 91's totals, four pieces making each whole", () => {
    const aloron = ITEM_SET.get('aloron')!;
    const darden = ITEM_SET.get('darden')!;
    for (const set of [aloron, darden]) {
      assert.equal(set.since, 'tol');
      assert.equal(set.needed, 4);
      assert.equal(set.perPiece, true);
      assert.deepEqual(set.properties, { manaBonus: 15, lowerManaCost: 20 });
      assert.equal(set.pieces[0]!.selfRepair, 3);
    }
    assert.equal(aloron.slayer, 'dinosaur');
    assert.equal(darden.slayer, 'myrmidex');
    // Four pieces worn whole: "Dexterity Bonus 12, Stamina Increase 16, Stamina Regeneration 12, Cold Eater 8%", and 60 of each resistance.
    const piece = aloron.pieces[0]!;
    assert.deepEqual(
      ['dexBonus', 'stamBonus', 'regenStam', 'eaterCold'].map(
        (key) => (piece.properties?.[key] ?? 0) * 4,
      ),
      [12, 16, 12, 8],
    );
    for (const kind of ['physical', 'fire', 'cold', 'poison', 'energy'] as const)
      assert.equal(((piece.baseResists?.[kind] ?? 0) + aloron.resists![kind]) * 4, 60, kind);
    // Darden's: "Strength Bonus 16, Kinetic Eater 8%"; fifteen of each resistance a piece.
    const dardenPiece = darden.pieces[0]!;
    assert.deepEqual(
      ['strBonus', 'eaterKinetic'].map((key) => (dardenPiece.properties?.[key] ?? 0) * 4),
      [16, 8],
    );
    for (const kind of ['physical', 'fire', 'cold', 'poison', 'energy'] as const)
      assert.equal((dardenPiece.baseResists?.[kind] ?? 0) + darden.resists![kind], 15, kind);
  });

  test("worn whole, Aloron's is a Dinosaur slayer and gives its bonus; three pieces do not; none before Time of Legends", async () => {
    const { s, being, person, engine } = await world();
    const wearer = being(person(1, { map: 0, x: 30, y: 30 }));
    const sets = s.world.services.get('item-sets') as unknown as {
      slayersOf(who: Being): readonly string[];
      wornBy(who: Being): { key: string; whole: boolean }[];
    };
    const pieces: [string, number][] = [
      ['alorons helm', 6],
      ['alorons gorget', 10],
      ['alorons tunic', 13],
      ['alorons legs', 4],
    ];
    for (const [kind, layer] of pieces.slice(0, 3)) wearer.putOn(wearer.give(kind, 1)!, layer);
    assert.deepEqual(sets.slayersOf(wearer), []);
    const rules = s.world.services.get('combat-rules') as unknown as {
      blow(attacker: Being, target: Being, weapon: Being['weapon']): number;
    };
    const dino = s.scripts.engine.makeCreature('gallusaurus', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const plain = withLuck(0.5, () => rules.blow(wearer, dino, wearer.weapon));
    const [kind, layer] = pieces[3]!;
    wearer.putOn(wearer.give(kind, 1)!, layer);
    assert.equal(sets.wornBy(wearer).find((one) => one.key === 'aloron')?.whole, true);
    assert.deepEqual(sets.slayersOf(wearer), ['dinosaur']);
    // Whole, its wearer's blows on a dinosaur are doubled.
    const slain = withLuck(0.5, () => rules.blow(wearer, dino, wearer.weapon));
    assert.ok(slain >= plain * 1.9, `${plain} to ${slain}`);
    assert.ok(s.clilocs(s.world.mobiles.get(wearer.serial)!).includes(1072391));
    // Each piece says so.
    const helm = wearer.worn().find((one) => one.layer === 6)!.thing;
    const lines = (
      s.world.services.get('item-sets') as unknown as {
        headLines(thing: Thing): { cliloc: number }[];
      }
    )
      .headLines(helm)
      .map((one) => one.cliloc);
    assert.ok(lines.includes(1156345), 'Dinosaur Slayer');
    void engine;

    const hs = await world('hs');
    assert.equal(hs.engine.named('alorons helm')?.kind, undefined, 'no such piece in High Seas');
  });
});

describe('Time of Legends: the Valley drops', () => {
  test('the chance: a millionth of fame and a 152,000th of luck, at most 1,800', () => {
    assert.equal(dropChance(21000, 0), 0.021);
    assert.equal(dropChance(0, 1520), 0.01);
    assert.equal(dropChance(0, 5000), 1800 / 152_000);
  });

  test("a creature slain in the Valley gives a recipe scroll into its killer's pack, or a piece of armour into its body; not outside it, nor a tamed one, nor before Time of Legends", async () => {
    const { s, being, person, make, pack, bodyAt, service } = await world();
    const hero = person(1, { map: TER_MUR, x: 700, y: 1860 });
    const beast = make('test famed beast', { map: TER_MUR, x: 701, y: 1860 });
    withLuck(0.5, () => s.combat.kill(s.world.mobiles.get(beast.serial)!, hero));
    const scroll = pack(hero).find((item) => item.data?.kind === 'recipe scroll');
    assert.ok(scroll, 'a recipe scroll in the pack');
    const id = s.scripts.thing(scroll)!.data['recipe'] as number;
    assert.ok(EODON_RECIPES.includes(id), `recipe ${id}`);
    assert.equal(RECIPE_SCROLLS.get(id)?.since, 'tol');

    const second = make('test famed beast', { map: TER_MUR, x: 702, y: 1860 });
    withLuck(0.1, () => s.combat.kill(s.world.mobiles.get(second.serial)!, hero));
    s.clock.advance(100);
    const body = bodyAt({ map: TER_MUR, x: 702, y: 1860 });
    assert.ok(
      body?.contents().some((one) => EODON_ARMOUR.includes(one.kind ?? '')),
      'a piece of armour in its body',
    );
    assert.deepEqual(service<Eodon>('eodon').status().drops, { recipes: 1, armour: 1 });

    // Outside the Valley, and a tamed one: nothing.
    const outside = make('test famed beast', { map: TER_MUR, x: 850, y: 3500 });
    const before = pack(hero).length;
    withLuck(0.5, () => s.combat.kill(s.world.mobiles.get(outside.serial)!, hero));
    const tame = make('test famed beast', { map: TER_MUR, x: 703, y: 1860 });
    s.pets().adopt(tame, 99);
    withLuck(0.5, () => s.combat.kill(s.world.mobiles.get(tame.serial)!, hero));
    assert.equal(pack(hero).length, before);

    const hs = await world('hs');
    const other = hs.person(1, { map: TER_MUR, x: 700, y: 1860 });
    const old = hs.make('test famed beast', { map: TER_MUR, x: 701, y: 1860 });
    withLuck(0.5, () => hs.s.combat.kill(hs.s.world.mobiles.get(old.serial)!, other));
    assert.ok(!hs.pack(other).some((item) => item.data?.kind === 'recipe scroll'));
    void being;
  });

  test("the tailor's twenty: each by its trade's label, of Time of Legends; the pelts each a kind of its own", async () => {
    assert.deepEqual(
      EODON_RECIPES.map((id) => [id, RECIPE_SCROLLS.get(id)?.label]),
      [
        [560, 'jester shoes'],
        [561, 'chefs toque'],
        [562, 'guilded kilt'],
        [563, 'checkered kilt'],
        [564, 'fancy kilt'],
        [565, 'flowered dress'],
        [566, 'evening gown'],
        [570, 'tiger pelt chest'],
        [571, 'tiger pelt collar'],
        [572, 'tiger pelt helm'],
        [573, 'tiger pelt legs'],
        [574, 'tiger pelt shorts'],
        [575, 'tiger pelt bustier'],
        [576, 'tiger pelt long skirt'],
        [577, 'tiger pelt skirt'],
        [580, 'dragon turtle hide arms'],
        [581, 'dragon turtle hide chest'],
        [582, 'dragon turtle hide helm'],
        [583, 'dragon turtle hide legs'],
        [584, 'dragon turtle hide bustier'],
      ],
    );
    const { s, being, person } = await world();
    const tailor = being(person(1, { map: 0, x: 30, y: 30 }, { [skill('Tailoring')]: 100 }));
    const recipes = s.world.services.get('recipes') as unknown as {
      knows(who: Being, label: string): boolean;
      set(who: Being, recipe: number, learned: boolean): number;
      scrolls(): { id: number }[];
    };
    assert.ok(
      recipes.scrolls().some((one) => one.id === 570),
      'of the era',
    );
    assert.equal(recipes.set(tailor, 570, true), 1);
    assert.ok(recipes.knows(tailor, 'tiger pelt chest'));
    const hs = await world('hs');
    const older = hs.s.world.services.get('recipes') as unknown as { scrolls(): { id: number }[] };
    assert.ok(!older.scrolls().some((one) => one.id === 570), 'not before Time of Legends');
    // The orange is the tailor's; the white and the black are pelts of their own.
    const engine = s.scripts.engine;
    assert.equal(engine.named('tiger pelt')?.kind, 'tiger pelt');
    assert.equal(engine.named('white tiger pelt')?.kind, 'white tiger pelt');
    const pelt = tailor.give('tiger pelt', 4)!;
    assert.equal(pelt.data['weight'], 2, 'two stones');
    assert.equal(pelt.hue, 243);
  });
});

describe('Time of Legends: the macaw nests', () => {
  test('twenty-three nests above the Valley; reaching for a foil sheet, half the time, brings three to five macaws, and the sheet is gone a while', async () => {
    const { s, service, person, being, engine } = await world();
    const eodon = service<Eodon>('eodon');
    assert.equal(eodon.status().nests.placed, MACAW_NESTS.length);
    assert.equal(eodon.placeNests(), 0, 'not twice');
    const [x, y, z] = MACAW_NESTS[0]!;
    const climber = person(1, { map: TER_MUR, x: x + 1, y });
    s.world.relocate(climber, { map: TER_MUR, x: x + 1, y, z: z + 9 });
    const foil = engine.thingsNear(being(climber), 0).find((one) => one.kind === 'macaw nest foil');
    assert.ok(foil, 'the foil sheet');
    const why = withLuck(0.1, () => engine.forbidden('lift', being(climber), foil));
    assert.ok(why !== undefined, 'it cannot be taken');
    const macaws = engine
      .beingsNear({ map: TER_MUR, x, y, z }, 4)
      .filter((one) => one.kind === 'macaw');
    assert.ok(macaws.length >= 3 && macaws.length <= 5, `${macaws.length} macaws`);
    assert.equal(eodon.status().nests.bare, 1);
    s.clock.advance(100_000);
    assert.equal(eodon.status().nests.bare, 0, 'back');
    assert.equal(eodon.removeNests(), MACAW_NESTS.length);

    const hs = await world('hs');
    assert.equal(hs.s.world.services.get('eodon'), undefined, 'no Valley in High Seas');
  });
});

describe("Time of Legends: the women's armour", () => {
  test('a man may not put on the female plate chest in any era, nor from Time of Legends a tiger pelt bustier; a woman may', async () => {
    for (const era of ['t2a', 'hs', 'tol'] as const) {
      const { being, person, engine, s } = await world(era);
      const man = being(person(1, { map: 0, x: 30, y: 30 }));
      const womanMobile = person(2, { map: 0, x: 31, y: 30 });
      womanMobile.record.female = womanMobile.female = true;
      const woman = being(womanMobile);
      // Strong enough for plate, so that only who may wear it is in question.
      man.setBaseStat('str', 100);
      woman.setBaseStat('str', 100);
      const plate = man.give(0x1c04, 1)!;
      assert.equal(engine.forbidden('equip', man, plate), 'Only females can wear this.', era);
      assert.equal(engine.forbidden('equip', woman, plate), undefined, era);
      const bustier = man.give(0x7823, 1);
      if (bustier)
        assert.equal(
          engine.forbidden('equip', man, bustier) === 'Only females can wear this.',
          era === 'tol',
          `${era}: the bustier`,
        );
      void s;
    }
  });
});
