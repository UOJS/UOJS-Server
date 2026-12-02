import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { formProblem } from '../scripts/game/spells/necromancy/_necro.ts';
import { scene } from './support/scene.ts';

/**
 * One guise refused while in another: a necromancer's or an arcanist's form
 * while polymorphed, disguised or under Incognito; Polymorph while in such a
 * form or in savage paint; Incognito in savage paint (game/magic/_guises.ts).
 */

const MAGERY = SKILL_NAMES.indexOf('Magery');
const SPELL = { incognito: 35, polymorph: 56 };

interface Disguises {
  incognito(who: Being, seconds: number): void;
  polymorph(who: Being, body: number, seconds?: number): void;
  end(who: Being): void;
}

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  return { s, being, service, disguises: service<Disguises>('disguises') };
}

describe('one guise while in another', () => {
  test("a necromancer's or an arcanist's form is refused while polymorphed or disguised, and fizzles under Incognito", async () => {
    const { s, being, service, disguises } = await world('ml');
    const weaver = service<{ formProblem(who: Being): string | undefined }>('spellweaving');
    const m = s.person(1, 'Mage', 30, 30);
    assert.equal(formProblem(being(m)), undefined, 'nothing in the way');
    disguises.polymorph(being(m), 0xd9);
    assert.equal(formProblem(being(m)), "You can't do that while polymorphed.");
    assert.equal(weaver.formProblem(being(m)), "You can't do that while polymorphed.");
    disguises.end(being(m));
    disguises.incognito(being(m), 60);
    assert.equal(formProblem(being(m)), 'The spell fizzles.');
    assert.equal(weaver.formProblem(being(m)), ' ', 'the weaving comes to nothing, with its sound');
  });

  test('Polymorph is refused in such a form and in savage paint; Incognito in savage paint', async () => {
    const { s, being, service } = await world('aos');
    const m = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    const forms = service<{
      take(who: Being, shape: { key: string; source: string }): void;
      undo(who: Being): boolean;
    }>('transformations');
    forms.take(being(m), { key: 'lich form', source: 'necromancer form' });
    assert.deepEqual(s.cast(m, SPELL.polymorph), ['You cannot polymorph while in that form.']);
    forms.undo(being(m));
    service<{ paint(who: Being): void }>('tribes').paint(being(m));
    assert.deepEqual(s.cast(m, SPELL.polymorph), ['You cannot polymorph while wearing body paint']);
    assert.deepEqual(s.cast(m, SPELL.incognito), [
      'You cannot use incognito while wearing body paint',
    ]);
  });
});
