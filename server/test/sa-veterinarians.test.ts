import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { vetFee } from '../scripts/game/creatures/veterinarians.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

/**
 * The veterinarians, from Stygian Abyss on: a pet's ghost raised for a fee
 * from the bank, by the game's table of fees, not too soon after it fell,
 * with two tenths of a point lost from its skills; and from Time of Legends a
 * broken automaton raised for nothing.
 */

const GOLD = 0x0eed;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const AUTOMATONS = (await bestiary()).filter((kind) => kind.key === 'kotlautomaton');

interface Pets {
  adopt(pet: Creature, master: Being): void;
  bond(pet: Being): boolean;
  petsOf(master: Being): Being[];
  handsFull(master: Being): number;
}

async function world(era: EraKey = 'sa') {
  const s = scene();
  for (const kind of AUTOMATONS) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /veterinar|automaton|pets/i.test(String(one.where))),
    [],
  );
  s.clock.advance(1000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const pets = (): Pets => s.world.services.get('pets') as unknown as Pets;
  const vet = s.npcs.spawn('veterinarian', { map: 0, x: 40, y: 30, z: 0 }, 0)!;
  s.scripts.being(vet).data['cantWalk'] = true;
  const owner = s.person(1, 'Owner', 30, 30, { [skill('Tinkering')]: 100 });
  const step = (m: Mobile, x: number, y: number): void => {
    s.world.relocate(m, { map: 0, x, y, z: 0 });
    s.scripts.stepped(m);
  };
  /** A bonded pet of the owner's, slain: its ghost. */
  const ghost = (kind = 'nightmare'): Creature => {
    const pet = s.scripts.engine.makeCreature(kind, { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    pets().adopt(pet, being(owner));
    pets().bond(pet);
    pet.slay();
    s.clock.advance(100);
    return pet;
  };
  const isOpen = (): boolean => owner.gumps.size > 0;
  const press = (button: number): void => {
    const [serial, open] = [...owner.gumps.entries()].at(-1)!;
    s.answer(owner, serial, open.typeId, button);
  };
  return { s, being, pets, vet, owner, step, ghost, isOpen, press };
}

describe('the veterinarians', () => {
  test("the fee, by tens of the pet's taming, as the game's table has it", () => {
    assert.deepEqual(
      [0, 10, 29.9, 30, 50, 79.9, 90, 95.1, 100, 109.9, 110, 120].map(vetFee),
      [0, 4, 4, 16, 100, 676, 4624, 4624, 12100, 12100, 30000, 30000],
    );
    assert.equal(vetFee(undefined), 0);
  });

  test("coming near a vet with a pet's ghost: held and asked; not too soon after it fell; paid from the bank", async () => {
    const w = await world();
    const pet = w.ghost();
    assert.equal(pet.dead, true);
    w.being(w.owner).bankBox.add(GOLD, 6000);
    const skillBefore = pet.skill('Wrestling');
    w.step(w.owner, 38, 30);
    assert.ok(w.isOpen(), "the vet's window");
    assert.equal(w.owner.frozen, true, 'held');
    // Too soon: its spirit lacks cohesion.
    w.press(1);
    assert.equal(w.owner.frozen, false);
    assert.ok(w.s.clilocs(w.owner).includes(1113279));
    assert.equal(pet.dead, true);
    // Ten minutes on, away and back: raised, for 4,624 from the bank.
    w.s.clock.advance(10 * 60_000);
    w.step(w.owner, 30, 30);
    w.step(w.owner, 38, 30);
    w.press(1);
    assert.equal(pet.dead, false);
    assert.ok(Math.abs(pet.skill('Wrestling') - (skillBefore - 0.2)) < 1e-6, 'two tenths lost');
    assert.equal(w.being(w.owner).bankBox.gold, 6000 - 4624);
    assert.ok(w.s.clilocs(w.owner).includes(1060398));
    assert.ok(
      w.s.events.some((e) => e.type === 'veterinarians.resurrected' && e.data['fee'] === 4624),
    );
  });

  test('declined, or the bank too poor, the ghost stays a ghost', async () => {
    const w = await world();
    const pet = w.ghost();
    w.s.clock.advance(10 * 60_000);
    w.step(w.owner, 38, 30);
    w.press(2);
    assert.ok(w.s.clilocs(w.owner).includes(1113197));
    w.step(w.owner, 30, 30);
    w.step(w.owner, 38, 30);
    w.press(1);
    assert.ok(w.s.clilocs(w.owner).includes(1060020), 'not enough in the bank');
    assert.equal(pet.dead, true);
    // Left unanswered a minute, the window goes and they may move.
    w.step(w.owner, 30, 30);
    w.step(w.owner, 38, 30);
    assert.equal(w.owner.frozen, true);
    w.s.clock.advance(61_000);
    assert.equal(w.owner.frozen, false);
  });

  test('before Stygian Abyss a vet raises nothing', async () => {
    const w = await world('aos');
    w.ghost();
    w.s.clock.advance(10 * 60_000);
    w.step(w.owner, 38, 30);
    assert.equal(w.isOpen(), false);
    assert.equal(w.owner.frozen, false);
  });

  test('from Time of Legends a broken automaton is raised for nothing', async () => {
    const w = await world('tol');
    const automaton = w.s.scripts.engine.makeCreature(
      'kotlautomaton',
      { map: 0, x: 31, y: 30, z: 0 },
      0,
    )!;
    w.pets().adopt(automaton, w.being(w.owner));
    w.pets().bond(automaton);
    automaton.slay();
    w.s.clock.advance(100);
    assert.equal(w.pets().petsOf(w.being(w.owner)).length, 0);
    assert.ok(
      w
        .being(w.owner)
        .pack!.contents()
        .some((one) => one.kind === 'broken automaton head'),
    );
    w.step(w.owner, 38, 30);
    assert.ok(w.isOpen());
    w.press(1);
    const back = w.pets().petsOf(w.being(w.owner));
    assert.equal(back.length, 1);
    assert.equal(back[0]!.kind, 'kotlautomaton');
    assert.ok(
      !w
        .being(w.owner)
        .pack!.contents()
        .some((one) => one.kind === 'broken automaton head'),
    );
    assert.ok(
      w.s.events.some((e) => e.type === 'veterinarians.resurrected' && e.data['fee'] === 0),
    );
  });
});
