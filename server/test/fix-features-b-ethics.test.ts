import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

interface Ethics {
  of(who: Being | number): { ethic: 'hero' | 'evil'; power: number } | undefined;
  set(
    who: Being | number,
    ethic: 'hero' | 'evil' | null,
    numbers?: { power?: number; history?: number },
  ): string | undefined;
}

async function setUp() {
  const s = scene();
  Object.assign(s.world.maps.get(0)!, { name: 'Felucca', width: 7168, height: 4096 });
  await s.scripts.load(null);
  s.scripts.setSetting('system:ethics', 'enabled', true);
  const ethics = (): Ethics => s.world.services.get('ethics') as unknown as Ethics;
  const inFaction = (who: Mobile, faction: 'true' | 'council' | 'minax' | 'shadow'): void =>
    s.world.setScriptData('factions', `member:${who.serial}`, {
      faction,
      name: who.name,
      points: 10,
      joined: Date.now(),
    });
  const being = (m: Mobile): Being => s.scripts.being(m);
  return { s, ethics, inFaction, being };
}

describe('ethics: fixes of the 3 December audit', () => {
  test('Holy Item will not imbue a talisman', async () => {
    const { s, ethics, inFaction, being } = await setUp();
    const hero = s.person(1, 'Hero', 100, 100);
    inFaction(hero, 'true');
    ethics().set(being(hero), 'hero', { power: 50 });
    const talisman = s.world.items.create(0x2f58, {
      kind: 'equipped',
      parent: hero.serial,
      layer: 9,
    });
    s.say(hero, "Vidda K'balc");
    s.pick(hero, talisman);
    assert.notEqual(talisman.hue, 0x482, 'not coloured');
    assert.equal(ethics().of(1)?.power, 50, 'nothing spent');
    assert.ok(s.told(hero).includes('You may not imbue that.'));
  });

  test('without the factions, nobody loses their ethic', async () => {
    const { s, ethics, inFaction, being } = await setUp();
    const hero = s.person(1, 'Hero', 100, 100);
    inFaction(hero, 'true');
    ethics().set(being(hero), 'hero', { power: 50 });
    const factions = s.world.services.get('factions');
    s.world.services.delete('factions');
    try {
      assert.equal(ethics().of(being(hero))?.ethic, 'hero', 'kept');
    } finally {
      s.world.services.set('factions', factions!);
    }
    assert.equal(ethics().of(being(hero))?.ethic, 'hero', 'still kept with the factions back');
  });
});
