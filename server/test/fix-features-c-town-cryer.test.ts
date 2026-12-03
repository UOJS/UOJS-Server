import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import { GREETINGS } from '../scripts/game/features/town-cryer/_data.ts';
import type { TownCryerStaff } from '../scripts/game/features/town-cryer/index.ts';
import { QUESTS } from '../scripts/game/features/town-cryer/quests.ts';
import { scene } from './support/scene.ts';

/** The Town Cryer: the greeting spared until a new one, the shard's or the game's; a quest's starter items refused in words. */

const TRAMMEL = 1;
const GREETING = 0x5000 + 0x7c03;
const at = (x: number, y: number) => ({ map: TRAMMEL, x, y, z: 0 });

async function world() {
  const s = scene();
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096, since: 'uor' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(2000);
  s.scripts.engine.makeCreature('towncrier', at(1001, 1000), 0);
  const cryer = () => s.world.services.get('town-cryer') as unknown as TownCryerStaff;
  const who = s.person(1, 'Near', 10, 10);
  s.world.relocate(who, at(1000, 1000));
  const greetings = (): number =>
    s.packets(who, 0xb0).filter((p) => p.readUInt32BE(7) === GREETING).length;
  const enter = (): void => {
    s.world.events.emit('player.enter', { serial: who.serial, name: who.name });
    s.clock.advance(1500);
  };
  const spare = (): void => {
    const [serial, open] = [...who.gumps.entries()].find(([, g]) => g.typeId === GREETING)!;
    const layout = s
      .packets(who, 0xb0)
      .filter((p) => p.readUInt32BE(7) === GREETING)
      .at(-1)!;
    const text = layout.toString('latin1');
    const button = /\{ button 525 625 \d+ \d+ 1 0 (\d+) \}/.exec(text);
    answerGump(who, serial, open.typeId, {
      button: Number(button![1]),
      switches: [],
      text: new Map(),
    });
  };
  return { s, cryer, who, greetings, enter, spare };
}

test("a greeting running out shows nothing again to one spared; a new one of the game's does", async () => {
  const { cryer, greetings, enter, spare } = await world();
  const posted = cryer().staff('greeting', { title: 'Welcome', body1: 'A feast', days: 3 });
  assert.equal(typeof posted, 'string');
  enter();
  assert.equal(greetings(), 1);
  spare();
  const id = Number(/#(\d+)/.exec(posted as string)![1]);
  assert.equal(typeof cryer().staff('remove', { section: 'greeting', id }), 'string');
  enter();
  assert.equal(greetings(), 1, 'the greeting taken away shows nothing again');
  // A later publish's greeting comes: shown, though the shard wrote nothing.
  const added = { ...GREETINGS[0]!, key: 'a later publish', body: 1158000 };
  (GREETINGS as unknown as (typeof added)[]).push(added);
  try {
    enter();
    assert.equal(greetings(), 2, "the game's new greeting is shown");
  } finally {
    (GREETINGS as unknown as (typeof added)[]).pop();
  }
});

test("a quest's starter items asked for again too soon: how long to wait", async () => {
  const { s, who } = await world();
  const being: Being = s.scripts.being(who as Mobile);
  const quest = ML_QUESTS.get(QUESTS.sacrifice2)!;
  quest.onAccept!(being);
  const potions = () =>
    (being.pack?.contents() ?? []).filter((one) => one.kind === 'mysterious potion').length;
  assert.equal(potions(), 1);
  quest.onAccept!(being);
  assert.equal(potions(), 1, 'not again');
  assert.equal(s.clilocs(who).at(-1), 1158377);
});
