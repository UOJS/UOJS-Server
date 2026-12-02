import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { hide } from '../src/world/hiding.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES, checkSkill } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [HEALING, ANATOMY, HIDING, STEALTH, MEDITATION, TACTICS] = [
  'Healing',
  'Anatomy',
  'Hiding',
  'Stealth',
  'Meditation',
  'Tactics',
].map(skill) as [number, number, number, number, number, number];
const BANDAGE = 0x0e21;
const PLATE_CHEST = 0x1415;

/** A world in Age of Shadows, with plate that is known for what it is. */
async function aos() {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    armor: new Map([...s.world.content.armor, [PLATE_CHEST, 40]]),
    materials: new Map([[PLATE_CHEST, 'Plate']]),
    meditation: new Map(),
  };
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  /** Double-clicks bandages and picks the patient. */
  const bandage = (healer: Mobile, patient: Mobile): void => {
    const bandages = s.give(healer, BANDAGE, 5);
    s.scripts.use(healer, bandages);
    s.pick(healer, patient);
  };
  return { s, being, bandage };
}

describe('skills by the rules of Age of Shadows', () => {
  test('a bandage reaches two paces, works quicker, heals by a new rule, and a scratch does not make the fingers slip', async () => {
    const { s, bandage } = await aos();
    const healer = s.person(1, 'H', 30, 30, { [HEALING]: 100, [ANATOMY]: 100 });
    healer.hitsMax = 100;
    healer.hits = 10;
    withLuck(0, () => {
      bandage(healer, healer);
      // Dexterity 50: eleven less two and a half is nine (held to eight only from High Seas).
      s.clock.advance(8900);
      assert.equal(healer.hits, 10);
      // A blow of ten from a creature is no real blow.
      s.scripts.being(healer).damage(5);
      s.clock.advance(200);
    });
    // The least of an eighth of Anatomy, a fifth of Healing and four: 36.5, less the five, and no slip.
    assert.equal(healer.hits, 5 + 36);

    const friend = s.person(2, 'F', 32, 30);
    friend.hitsMax = 100;
    friend.hits = 50;
    withLuck(0, () => {
      bandage(healer, friend);
      // Four less a sixtieth of dexterity, rounded up: four seconds, at two paces.
      s.clock.advance(4100);
    });
    assert.equal(friend.hits, 86);
  });

  test('Stealth weighs armour by what it is and where, allows much more of it, and gives a step for every five points', async () => {
    const { s } = await aos();
    const sneak = s.person(1, 'S', 30, 30, { [HIDING]: 100, [STEALTH]: 85 });
    s.world.items.create(PLATE_CHEST, { kind: 'equipped', parent: sneak.serial, layer: 13 });
    hide(s.world, sneak);
    withLuck(0, () => s.skills.use(sneak, STEALTH));
    // A plate chest weighs twenty-five, under forty-two; eighty-five points of Stealth is seventeen steps.
    assert.deepEqual([sneak.hidden, sneak.stealthSteps], [true, 17]);
  });

  test('Meditation is not refused near death, is refused in hindering armour, and puts away what is in the hands', async () => {
    const { s } = await aos();
    const monk = s.person(1, 'M', 30, 30, { [MEDITATION]: 100 });
    monk.hits = 1;
    monk.mana = 0;
    withLuck(0, () => s.skills.use(monk, MEDITATION));
    assert.ok(monk.meditating, 'near death is no bar');
    const armoured = s.person(2, 'A', 40, 40, { [MEDITATION]: 100 });
    armoured.mana = 0;
    s.world.items.create(PLATE_CHEST, { kind: 'equipped', parent: armoured.serial, layer: 13 });
    withLuck(0, () => s.skills.use(armoured, MEDITATION));
    assert.deepEqual(
      [armoured.meditating, s.clilocs(armoured).at(-1)],
      [false, 500135], // Regenerative forces cannot penetrate your armor.
    );
  });

  test('a failed attempt teaches nothing, and a murderer brought back loses nothing', async () => {
    const { s, being } = await aos();
    const p = s.person(1, 'P', 30, 30, { [TACTICS]: 50 });
    // Tactics rose a moment ago, so no guaranteed gain is due: the roll is all there is.
    p.record.props = { guaranteedGains: { [TACTICS]: Date.now() / 1000 + 3600 } };
    // At fifty and with little else learnt, an attempt that cannot come off: about a third's chance of a gain from Age of Shadows on, against nearer a half before.
    withLuck(0.4, () => checkSkill(s.world, p, TACTICS, 0));
    assert.equal(p.skills[TACTICS], 500);
    const law = s.world.services.get('law') as unknown as { murdererPenalty(who: Being): boolean };
    p.shortMurders = 10;
    assert.equal(law.murdererPenalty(being(p)), false);
  });
});

describe('skill gain before Age of Shadows', () => {
  test('a failed attempt still teaches, a fifth as much as a success', async () => {
    const s = scene();
    await s.scripts.load(null);
    const p = s.person(1, 'P', 30, 30, { [TACTICS]: 50 });
    withLuck(0.4, () => checkSkill(s.world, p, TACTICS, 0));
    assert.equal(p.skills[TACTICS], 501);
  });
});
