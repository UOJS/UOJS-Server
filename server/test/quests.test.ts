import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { QUEST_WINDOW, questHelpers } from './support/quests.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('quests');

/** Doom raised on Malas, with Victoria beside the altar: the Summoning is the engine's first quest. */
async function summoning() {
  const s = scene();
  s.world.maps.set(3, {
    id: 3,
    name: 'Malas',
    fileIndex: 3,
    width: 2560,
    height: 2048,
    trammelRules: true,
    since: 'aos',
    tiles: undefined,
  });
  s.world.setEra('aos', { by: 'a test', backup: null });
  const kinds = [
    'darknightcreeper',
    'fleshrenderer',
    'impaler',
    'shadowknight',
    'abysmalhorror',
    'demonknight',
    'bonedemon',
    'skeletaldragon',
    'darkguardian',
    'wandererofthevoid',
    'varietydealer',
  ];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  await s.scripts.load(null);
  s.clock.advance(100);
  (s.world.services.get('doom') as unknown as { generate(): number }).generate();
  const victoria = s.npcs.spawn('skeleton', { map: 3, x: 440, y: 200, z: -1 }, 0)!;
  victoria.npc!.kind = 'victoria';
  const hero = s.person(1, 'Hero', 30, 30);
  s.world.relocate(hero, { map: 3, x: 441, y: 200, z: -1 });
  const q = questHelpers(s);
  const give = (from: Mobile, item: ItemRecord, to: Mobile): void => {
    lift(s.world, from, item.serial, item.amount);
    drop(s.world, from, item.serial, 0, 0, 0, to.serial);
  };
  const bones = (n: number): ItemRecord =>
    s.world.items.get(q.being(hero).give('daemon bone', n)!.serial)!;
  return { s, q, victoria, hero, give, bones };
}

describe('the quest engine', () => {
  test("a quester's Talk offers the quest; declined, nothing is kept; accepted, its first conversation leads to an objective", async () => {
    const { s, q, victoria, hero } = await summoning();
    q.choose(hero, victoria, 6159);
    assert.ok(q.has(hero, QUEST_WINDOW.offer), 'the offer window');
    assert.match(
      q.layout(hero, QUEST_WINDOW.offer),
      /xmfhtmlgumpcolor 98 140 312 200 1050020 0 1/,
      "Victoria's offer, in the client's words, scrolling",
    );
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /radio 85 350 9720 9723 1 1/);
    q.decline(hero);
    assert.ok(s.clilocs(hero).includes(1049018), 'You have declined the Quest.');
    assert.equal(q.state(hero), undefined);

    q.choose(hero, victoria, 6159);
    q.accept(hero);
    assert.ok(s.clilocs(hero).includes(1049019), 'You have accepted the Quest.');
    assert.equal(q.state(hero)?.key, 'the summoning');
    assert.ok(q.has(hero, QUEST_WINDOW.conversation), 'the conversation of accepting');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1050027/);
    q.read(hero);
    assert.deepEqual(
      q.state(hero)?.objectives.map((o) => o.key),
      ['collect bones'],
    );
    assert.ok(q.has(hero, QUEST_WINDOW.updated), 'Quest Log Updated');
    q.press(hero, QUEST_WINDOW.updated);
    assert.ok(q.has(hero, QUEST_WINDOW.log), 'the log opens from its button');
    assert.match(q.layout(hero, QUEST_WINDOW.log), /1050026/);
    // One quest at a time: another offer is not made.
    assert.equal(q.quests().offer(q.being(hero), 'the summoning'), false);
  });

  test('bones handed to Victoria count, the log shows how many; cancelling gives them back to the bank', async () => {
    const { s, q, victoria, hero, give, bones } = await summoning();
    q.choose(hero, victoria, 6159);
    q.accept(hero);
    q.read(hero);
    give(hero, bones(250), victoria);
    assert.equal(q.state(hero)?.objectives[0]?.progress, 250);
    q.quests().questButton(q.being(hero));
    const log = q.layout(hero, QUEST_WINDOW.log);
    assert.match(log, /1050028/, 'accepted, but the requirement is not yet met');
    assert.match(log, /1050019/, 'Number of bones collected:');
    // The player's own menu: the log, the conversation, and cancelling.
    const own = q
      .quests()
      .menu(q.being(hero), q.being(hero))
      .map((one) => one.cliloc);
    assert.deepEqual(own, [6154, 6156, 6155]);
    q.choose(hero, hero, 6155);
    assert.match(
      q.layout(hero, QUEST_WINDOW.cancel),
      /1049001/,
      'You have chosen to abort your quest:',
    );
    q.press(hero, QUEST_WINDOW.cancel, 1, [1]);
    assert.ok(s.clilocs(hero).includes(1049015), 'You have canceled your quest.');
    assert.ok(s.clilocs(hero).includes(1050030), 'the bones are returned');
    assert.equal(q.state(hero), undefined);
    const bank = q
      .being(hero)
      .bankBox.contents()
      .find((one) => one.kind === 'daemon bone');
    assert.equal(bank?.amount, 250);
  });

  test('the thousandth bone calls the Devourer; killed by one who fought it, its corpse holds a golden skull, and the quest is done', async () => {
    const { s, q, victoria, hero, give, bones } = await summoning();
    q.choose(hero, victoria, 6159);
    q.accept(hero);
    q.read(hero);
    give(hero, bones(1005), victoria);
    assert.ok(s.clilocs(hero).includes(1050038), 'the five more are handed back');
    assert.equal(q.state(hero)?.objectives[0]?.done, true);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1050021/, 'Well done brave soul');
    q.read(hero);
    const devourer = s.world
      .mobilesInRange(3, 441, 205, 0)
      .find((m) => m.npc && m.npc.kind === 'bonedemon');
    assert.ok(devourer, 'the Devourer stands at the altar');
    const altar = s.world.items.at(3, 441, 205).find((item) => item.itemId === 0x1216);
    assert.equal(altar?.hue, 0x66d, 'the altar glows while it lives');
    s.combat.kill(devourer, hero);
    s.clock.advance(600);
    assert.ok(s.clilocs(hero).includes(1050035), 'Search his corpse to claim your prize!');
    const corpse = s.world.items
      .at(3, devourer.x, devourer.y)
      .find((item) => item.itemId === 0x2006)!;
    s.world.relocate(hero, { map: 3, x: devourer.x, y: devourer.y + 1, z: -1 });
    // Opened as the client opens it: the double-click comes to every system's onHandle.
    s.world.itemHandled?.(hero, corpse, 'use', undefined);
    assert.ok(s.clilocs(hero).includes(1050022), 'awarded a golden skull');
    assert.ok(
      q
        .being(hero)
        .pack!.contents()
        .some((one) => one.kind === 'golden skull'),
    );
    assert.equal(q.state(hero), undefined, 'the quest is done');
    // It may be taken again at once.
    q.choose(hero, victoria, 6159);
    assert.ok(q.has(hero, QUEST_WINDOW.offer));
  });

  test('a Devourer killed by someone else, unfought, is no prize: Victoria calls another when they come back to her', async () => {
    const { s, q, victoria, hero, give, bones } = await summoning();
    q.choose(hero, victoria, 6159);
    q.accept(hero);
    q.read(hero);
    give(hero, bones(1000), victoria);
    q.read(hero);
    const devourer = s.world
      .mobilesInRange(3, 441, 205, 0)
      .find((m) => m.npc && m.npc.kind === 'bonedemon')!;
    s.combat.kill(devourer, devourer);
    s.clock.advance(600);
    assert.ok(s.clilocs(hero).includes(1050034), 'did not sufficiently prove your worth');
    s.clock.advance(600);
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1050021/,
      'she offers to summon it again',
    );
  });
});
