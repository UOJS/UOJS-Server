import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Recipe, Thing } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The human-bodied enemies of these eras: brigands, evil mages, executioners,
 * the savage tribe and its paint, the Cursed, the Zealots of Khaldun, the
 * golem controllers and their golems.
 */

const KINDS = [
  'brigand',
  'evilmage',
  'executioner',
  'savage',
  'savagerider',
  'savageshaman',
  'cursed',
  'khaldunzealot',
  'khaldunsummoner',
  'khaldunboneknight',
  'khaldunbonemagi',
  'boneknight',
  'bonemagi',
  'golemcontroller',
  'golem',
  'orc',
  'dragon',
];

async function world(era?: 'uor' | 'td' | 'aos') {
  const s = scene();
  for (const kind of await bestiary()) if (KINDS.includes(kind.key)) s.scripts.builtin(kind);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}
type Scene = Awaited<ReturnType<typeof world>>;
const spawn = (s: Scene, kind: string, x: number, y: number): Creature => {
  const made = s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
  assert.ok(made, kind);
  return made;
};
const mobileOf = (s: Scene, who: Being): Mobile => s.world.mobiles.get(who.serial)!;
const at = (who: Being, layer: number) => who.worn().find((piece) => piece.layer === layer)?.thing;
const corpseNear = (s: Scene, x: number, y: number) =>
  s.world.items.inRange(0, x, y, 1).find((item) => item.itemId === 0x2006);

describe('human enemies', () => {
  test('a brigand is dressed as ServUO dresses one, named, a murderer, and leaves its clothes on its body', async () => {
    const s = await world();
    const brigand = spawn(s, 'brigand', 30, 30);
    assert.match(brigand.name, /^\S+ the brigand$/);
    assert.equal(brigand.kindNotoriety, 6);
    assert.ok(at(brigand, 6)?.graphic === 0x1540, 'a bandana');
    assert.ok(at(brigand, 5)?.graphic === 0x1efd, 'a fancy shirt');
    assert.ok(at(brigand, 3)?.graphic === 0x170b, 'boots');
    assert.ok(at(brigand, 1) || at(brigand, 2), 'a weapon');
    assert.ok(at(brigand, 11), 'hair');
    const killer = s.person(1, 'Killer', 31, 30);
    s.combat.kill(mobileOf(s, brigand), killer);
    const corpse = corpseNear(s, 30, 30);
    assert.ok(corpse);
    const inside = s.world.items.childrenOf(corpse.serial).map((item) => item.itemId);
    for (const graphic of [0x1540, 0x1efd, 0x170b])
      assert.ok(inside.includes(graphic), `0x${graphic.toString(16)} on the body`);
    assert.ok(
      !inside.some((graphic) => graphic >= 0x203b && graphic <= 0x204d),
      'but not its hair',
    );
  });

  test("an evil mage is a man in a robe before Third Dawn, and of the evil mage's own body after, its robe in its pack", async () => {
    const before = await world('uor');
    const mage = spawn(before, 'evilmage', 30, 30);
    assert.equal(mage.body, 400);
    assert.equal(at(mage, 22)?.graphic, 0x1f03);
    assert.ok(mage.natural?.abilities.includes('casts spells'));
    const after = await world('td');
    const later = spawn(after, 'evilmage', 30, 30);
    assert.equal(later.body, 124);
    assert.equal(at(later, 22), undefined);
    after.combat.kill(mobileOf(after, later), after.person(1, 'Killer', 31, 30));
    const corpse = corpseNear(after, 30, 30)!;
    assert.ok(
      after.world.items.childrenOf(corpse.serial).some((item) => item.itemId === 0x1f03),
      'its robe',
    );
  });

  test('the Zealots of Khaldun rise as a bone knight and a bone mage that carry their hauls and fight on', async () => {
    const s = await world();
    const zealot = spawn(s, 'khaldunzealot', 30, 30);
    assert.equal(at(zealot, 2)?.hue, 0x835, 'a shield of the zealots');
    const killer = s.person(1, 'Killer', 31, 30);
    s.combat.kill(mobileOf(s, zealot), killer);
    assert.equal(corpseNear(s, 30, 30), undefined, 'no body of its own');
    const risen = s.scripts.engine.creatures().find((one) => one.kind === 'khaldunboneknight');
    assert.ok(risen, 'a bone knight in its place');
    assert.equal(risen.fighting?.serial, killer.serial);
    assert.equal(risen.natural?.noKillAwards, true, 'its fall gives nothing');
    const summoner = spawn(s, 'khaldunsummoner', 40, 40);
    s.combat.kill(mobileOf(s, summoner), s.person(2, 'Other', 41, 40));
    assert.ok(s.scripts.engine.creatures().some((one) => one.kind === 'khaldunbonemagi'));
  });

  test('an executioner, the Cursed, a golem controller and a golem are as ServUO has them', async () => {
    const s = await world();
    const executioner = spawn(s, 'executioner', 30, 30);
    assert.equal(at(executioner, 2)?.graphic, 0x0f45, "an executioner's axe");
    const cursed = spawn(s, 'cursed', 32, 30);
    assert.ok(cursed.hue >= 0x8596 && cursed.hue <= 0x8599);
    assert.match(cursed.name, /the Cursed$/);
    const controller = spawn(s, 'golemcontroller', 34, 30);
    assert.equal(at(controller, 22)?.hue, 2117, 'arcane robes');
    assert.match(controller.name, /the controller$/);
    const golem = spawn(s, 'golem', 36, 30);
    assert.equal(golem.natural?.poisonImmune, 4);
    assert.equal(golem.natural?.dispels, true);
  });
});

describe('the savage tribe', () => {
  test('savages are dressed in bone and masks, and strike dragons three times as hard', async () => {
    const s = await world();
    const savage = withLuck(0.01, () => spawn(s, 'savage', 30, 30));
    assert.equal(at(savage, 2)?.graphic, 0x0f62, 'a spear');
    assert.equal(at(savage, 19)?.graphic, 0x144e, 'bone arms');
    assert.equal(at(savage, 6)?.graphic, 0x154b, 'a savage mask');
    const tribes = s.world.services.get('tribes') as unknown as {
      savageBlow(target: Being, damage: number): number;
    };
    assert.equal(tribes.savageBlow(spawn(s, 'dragon', 40, 40), 10), 30);
    assert.equal(tribes.savageBlow(spawn(s, 'orc', 42, 40), 10), 10);
    const rider = spawn(s, 'savagerider', 33, 30);
    assert.equal(at(rider, 25)?.graphic, 0x3eb8, 'on its ridgeback');
  });

  test('savage kin paint, cooked from a tribal berry, keeps savages off; attacking one burns it away; an oil cloth wipes it off', async () => {
    const s = await world();
    const cook = s.person(1, 'Cook', 30, 30, { 13: 100 });
    const paint = s.scripts.being(cook).give('savage kin paint', 1)!;
    s.scripts.use(cook, s.world.items.get(paint.serial)!);
    const me = s.scripts.being(cook);
    assert.equal(me.body, 183, 'painted as a savage');
    assert.ok(s.clilocs(cook).includes(1042537));
    const savage = spawn(s, 'savage', 33, 30);
    assert.notEqual(s.scripts.engine.forbidden('harm', savage, me), undefined, 'not its prey');
    for (let i = 0; i < 10; i++) s.scripts.engine.creatureThinks(savage);
    s.clock.advance(3000);
    assert.equal(savage.fighting, undefined, 'it leaves the painted alone');
    // Struck by the painted, the paint burns away.
    s.scripts.engine.reportHarm(me, savage);
    assert.equal(me.body, 400, 'the paint burnt off');
    assert.ok(
      s.clilocs(cook).includes(1040008),
      'Your skin is scorched as the tribal paint burns away!',
    );
    // Painted again, and wiped clean.
    const more = me.give('savage kin paint', 1)!;
    s.scripts.use(cook, s.world.items.get(more.serial)!);
    assert.equal(me.body, 183);
    const cloth = me.give('oil cloth', 1)!;
    s.scripts.use(cook, s.world.items.get(cloth.serial)!);
    s.pick(cook, cook);
    assert.equal(me.body, 400);
    assert.ok(s.clilocs(cook).includes(1040006), 'You wipe away all of your body paint.');
    assert.equal(cloth.exists, false);
  });

  test('a cook of 80 makes savage kin paint of a tribal berry (not an apple) and an open sack of flour', async () => {
    const s = scene();
    for (const kind of await bestiary()) if (KINDS.includes(kind.key)) s.scripts.builtin(kind);
    s.world.content = {
      ...s.world.content,
      crafts: {
        ...s.world.content.crafts,
        Cooking: { skill: 13, chanceAtMin: 0, recipes: [] as never },
      },
    };
    await s.scripts.load(null);
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly Recipe[];
      make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
    };
    const recipe = crafting.recipes('Cooking').find((one) => one.label === 'savage kin paint');
    assert.deepEqual(recipe?.skill, [80, 80]);
    const cook = s.person(1, 'Cook', 30, 30, { 13: 80 });
    const me = s.scripts.being(cook);
    const skillet = me.give(0x097f, 1)!;
    me.give(0x103a, 1);
    me.give(0x09d0, 3); // apples, which will not do
    withLuck(0, () => crafting.make(me, skillet, 'Cooking', recipe!));
    s.clock.advance(3000);
    assert.equal(
      me.pack?.contents().some((thing) => thing.kind === 'savage kin paint'),
      false,
      'not of apples',
    );
    me.give('tribal berry', 1);
    withLuck(0, () => crafting.make(me, skillet, 'Cooking', recipe!));
    s.clock.advance(3000);
    assert.equal(
      me.pack?.contents().filter((thing) => thing.kind === 'savage kin paint').length,
      1,
    );
  });
});
