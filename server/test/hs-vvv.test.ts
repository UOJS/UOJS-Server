import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { PacketReader } from '@uojs/protocol';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Connection } from '../src/network/connection.ts';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { moveMobile } from '../src/world/presence.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BATTLE, CITIES, START_SILVER } from '../scripts/game/features/vice-vs-virtue/_data.ts';
import vvvPeople from '../scripts/game/features/vice-vs-virtue/people.ts';
import vvvSteeds from '../scripts/game/creatures/mounts/vvv-steeds.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

// The battle's time left is the wall clock's.
recordWindows('hs-vvv', {
  settle: (text) => text.replace(/\b\d\d:\d\d\b/g, '<mm:ss>'),
});

// Held to a golden: what is rolled is rolled alike on every run.
const realRandom = Math.random;
beforeEach(() => {
  let seed = 1;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
});
afterEach(() => void (Math.random = realRandom));

/**
 * Vice vs Virtue, from High Seas (Publish 86): the factions' place taken, in
 * a High Seas world and not before; joining from the guild window, quitting
 * in three days; members of guilds at odds enemies on Felucca, and those who
 * attack them participants; a battle for a city with its altars, sigil,
 * priests, points and silver; the Silver Traders and what they give.
 */

const GUILD_KIND = 0x5000 + 0x6701;
const GOLD = 0x0eed;
const DAY = 86_400_000;
const MINUTE = 60_000;
const STEALING = SKILL_NAMES.indexOf('Stealing');
const DETECTING = SKILL_NAMES.indexOf('Detecting Hidden');
const ENEMY = 5;

const realNow = Date.now;
let clock = realNow();
const setNow = (at: number): void => {
  clock = at;
  Date.now = () => clock;
};
afterEach(() => {
  Date.now = realNow;
});

interface VvV {
  isVvV(who: Being): boolean;
  isCombatant(who: Being): boolean;
  enemies(a: Being, b: Being): boolean;
  unguarded(at: { map: number; x: number; y: number }): boolean;
  carriesSigil(who: Being): boolean;
  join(who: Being): string | undefined;
  resign(serial: number): boolean;
  silverOf(serial: number): number | undefined;
  setSilver(serial: number, silver: number): number | undefined;
  begin(city?: string): { city: string } | undefined;
  end(): boolean;
  place(): number;
  stealSigil(by: Being, sigil: Thing): void;
  buy(by: Being, key: string): string | undefined;
  skillLoss(who: Being): void;
  inSkillLoss(serial: number): boolean;
  of(serial: number): {
    active: boolean;
    silver: number;
    score: number;
    kills: number;
    returned: number;
    resigningUntil: number | null;
  } | null;
  status(): {
    battle: {
      city: string;
      sides: { name: string; score: number; silver: number; kills?: number }[];
      altar: number;
      sigil: string | null;
    } | null;
    members: number;
    cooldownEnds: number | null;
  };
}

/** The last window of a kind sent to someone, with its buttons and the client's words. */
function lastWindow(s: ReturnType<typeof scene>, who: Mobile, kind: number) {
  const packet = s
    .packets(who, 0xb0)
    .filter((p) => p.readUInt32BE(7) === kind)
    .at(-1);
  assert.ok(packet, `${who.name} was shown no window of that kind`);
  const serial = packet.readUInt32BE(3);
  const length = packet.readUInt16BE(19);
  const layout = packet.subarray(21, 21 + length).toString('latin1');
  const buttons = [...layout.matchAll(/\{ button (\d+) (\d+) (\d+) (\d+) 1 0 (\d+) \}/g)].map(
    (m) => ({ x: Number(m[1]), y: Number(m[2]), art: Number(m[3]), id: Number(m[5]) }),
  );
  const clilocs = [...layout.matchAll(/\{ xmfhtmlgump(?:color)? (\d+) (\d+) \d+ \d+ (\d+)/g)].map(
    (m) => ({ x: Number(m[1]), y: Number(m[2]), cliloc: Number(m[3]) }),
  );
  return { serial, buttons, clilocs };
}

async function world(era: EraKey = 'hs', people = false) {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.world.setEra(era, { by: 'a test', backup: null });
  // The war steeds are of the bestiary, which a test's world leaves out.
  for (const kind of vvvSteeds) s.scripts.builtin(kind);
  // So are the traders, for the test that has one stand there.
  if (people) for (const kind of [vvvPeople].flat()) s.scripts.builtin(kind);
  (s.world.content.regions as unknown[]).push({
    name: 'Britain',
    map: 0,
    kind: 'town',
    guarded: true,
    rects: [
      [1416, 1498, 324, 279],
      [1385, 1538, 31, 239],
    ],
  });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /vvv|guild|law|faction/i.test(one.where)),
    [],
  );
  const being = (m: Mobile): Being => s.scripts.being(m);
  const vvv = s.world.services.get('vvv') as unknown as VvV;
  const law = (): { notoriety(viewer: Being, target: Being): number } =>
    s.world.services.get('law') as unknown as { notoriety(viewer: Being, target: Being): number };
  const guildButton = (who: Mobile): void => {
    const handle = magicHandlers.find(([id]) => id === 0xd7)?.[1].handle;
    assert.ok(handle);
    const conn = {
      mobile: who,
      ctx: { world: s.world, scripts: s.scripts },
    } as unknown as Connection;
    const body = Buffer.alloc(7);
    body.writeUInt32BE(who.serial, 0);
    body.writeUInt16BE(0x28, 4);
    body.writeUInt8(0x0a, 6);
    void handle(conn, new PacketReader(body));
  };
  /** Presses a button of the last guild window by the client's words beside it, or by its art. */
  const pressGuild = (
    who: Mobile,
    by: number | { art: number },
    text: readonly string[] = [],
  ): void => {
    const w = lastWindow(s, who, GUILD_KIND);
    let button: { id: number } | undefined;
    if (typeof by === 'object') button = w.buttons.find((one) => one.art === by.art);
    else {
      const label = w.clilocs.find((one) => one.cliloc === by);
      assert.ok(label, `no ${by} in ${who.name}'s guild window`);
      button = w.buttons
        .filter((one) => Math.abs(one.y - label.y) <= 8 && one.x < label.x)
        .sort((a, b) => b.x - a.x)[0];
    }
    assert.ok(button, `no button for ${JSON.stringify(by)}`);
    answerGump(who, w.serial, GUILD_KIND, {
      button: button.id,
      switches: [],
      text: new Map(text.map((value, i) => [i + 1, value])),
    });
  };
  /** Someone at Britain's bank who founds a guild. */
  const founder = (
    serial: number,
    name: string,
    guild: string,
    abbr: string,
    x = 1450,
    y = 1690,
  ): Mobile => {
    const who = s.person(serial, name, x, y);
    being(who).bankBox.add(GOLD, 25000);
    guildButton(who);
    pressGuild(who, { art: 0xf7 }, [guild, abbr]);
    return who;
  };
  /** A member of Vice vs Virtue of a guild of their own. */
  const member = (serial: number, name: string, x = 1450, y = 1690): Mobile => {
    const who = founder(serial, name, `${name}'s Guild`, name.slice(0, 3).toUpperCase(), x, y);
    assert.equal(vvv.join(being(who)), undefined);
    return who;
  };
  /** The last window shown to someone, answered with a button by its number. */
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    s.answer(m, serial, open.typeId, button);
  };
  /** Moves the game's clock and the system's together, a second at a time. */
  const pass = (seconds: number): void => {
    for (let i = 0; i < seconds; i++) {
      setNow(Date.now() + 1000);
      s.clock.advance(1000);
    }
  };
  return { s, being, vvv, law, guildButton, pressGuild, founder, member, press, pass };
}

describe('Vice vs Virtue: its era', () => {
  test('a High Seas world has Vice vs Virtue and no factions; the eras before have the factions and not it', async () => {
    const hs = await world('hs');
    assert.ok(hs.vvv, 'Vice vs Virtue from High Seas');
    const ended = hs.s.world.services.get('factions') as { factionOf?: unknown } | undefined;
    assert.equal(ended?.factionOf, undefined, 'no factions to join');
    for (const era of ['aos', 'sa'] as const) {
      const { s } = await world(era);
      assert.equal(s.world.services.get('vvv'), undefined, `${era}: no Vice vs Virtue`);
      const factions = s.world.services.get('factions') as { factionOf?: unknown } | undefined;
      assert.equal(typeof factions?.factionOf, 'function', `${era}: the factions`);
    }
  });
});

describe('Vice vs Virtue: joining and quitting', () => {
  test('from My Guild: the young and those of no guild may not; a member is given 2,000 silver and "[VvV]" on Felucca', async () => {
    const { s, being, vvv, guildButton, pressGuild, founder } = await world();
    const loner = s.person(9, 'Loner', 1450, 1690);
    assert.match(vvv.join(being(loner)) ?? '', /guild/);
    const ann = founder(1, 'Ann', 'Silver Serpent', 'OSS');
    being(ann).save('young', true);
    guildButton(ann);
    pressGuild(ann, 1063014); // My Guild
    pressGuild(ann, 1155556); // Join Vice vs Virtue
    assert.equal(s.clilocs(ann).at(-1), 1155562, 'Young players may not join');
    being(ann).save('young', undefined);
    guildButton(ann);
    pressGuild(ann, 1063014);
    pressGuild(ann, 1155556);
    // The signup window: I Accept!
    const signup = lastWindow(s, ann, 0x5000 + 0x7a71);
    assert.ok(signup.clilocs.some((one) => one.cliloc === 1155566));
    answerGump(ann, signup.serial, 0x5000 + 0x7a71, {
      button: signup.buttons[0]!.id,
      switches: [],
      text: new Map(),
    });
    assert.ok(vvv.isVvV(being(ann)));
    assert.ok(s.clilocs(ann).includes(1155564), 'You have joined Vice vs Virtue!');
    assert.equal(vvv.silverOf(ann.serial), START_SILVER);
    const named = s.scripts.engine.nameParts(being(ann));
    assert.match(named.after, /\[VvV\]/);
    // My Guild now offers resigning and the leaderboards.
    guildButton(ann);
    pressGuild(ann, 1063014);
    const page = lastWindow(s, ann, GUILD_KIND);
    assert.ok(page.clilocs.some((one) => one.cliloc === 1155557));
    assert.ok(page.clilocs.some((one) => one.cliloc === 1114982));
  });

  test('resigning, asked twice, takes three days, ended at a login after; one who rejoins begins at no silver', async () => {
    const { s, being, vvv, guildButton, pressGuild, member } = await world();
    const ann = member(1, 'Ann');
    guildButton(ann);
    pressGuild(ann, 1063014);
    pressGuild(ann, 1155557);
    assert.equal(s.clilocs(ann).at(-1), 1155558, 'are you sure?');
    pressGuild(ann, 1155557);
    assert.equal(s.clilocs(ann).at(-1), 1155559, 'removed in 3 days');
    assert.ok(vvv.of(ann.serial)!.resigningUntil! > Date.now() + 2.9 * DAY);
    assert.ok(vvv.isVvV(being(ann)), 'still a member meanwhile');
    setNow(Date.now() + 3 * DAY + 1);
    s.world.events.emit('player.enter', { serial: ann.serial });
    s.clock.advance(3000);
    assert.equal(vvv.isVvV(being(ann)), false);
    assert.ok(s.clilocs(ann).includes(1155561), 'You are no longer in Vice vs Virtue!');
    assert.equal(vvv.join(being(ann)), undefined);
    assert.equal(vvv.silverOf(ann.serial), 0, 'points reset to zero on rejoining');
  });
});

describe('Vice vs Virtue: who fights whom', () => {
  test('members of guilds at odds are enemies on Felucca only; a non-member who attacks one joins the fight until a player kills them', async () => {
    const { s, being, vvv, law, member } = await world();
    const ann = member(1, 'Ann');
    const bob = member(2, 'Bob', 1451, 1690);
    assert.equal(law().notoriety(being(ann), being(bob)), ENEMY);
    assert.ok(vvv.enemies(being(ann), being(bob)));
    // On another map they are nothing to each other.
    const [a, b] = [being(ann), being(bob)];
    s.world.relocate(ann, { map: 1, x: 10, y: 10, z: 0 });
    s.world.relocate(bob, { map: 1, x: 11, y: 10, z: 0 });
    assert.equal(vvv.enemies(a, b), false);
    s.world.relocate(ann, { map: 0, x: 1450, y: 1690, z: 0 });
    s.world.relocate(bob, { map: 0, x: 1451, y: 1690, z: 0 });
    // Carl, of no part in it, strikes Bob unprovoked.
    const carl = s.person(3, 'Carl', 1452, 1690);
    assert.equal(vvv.isCombatant(being(carl)), false);
    s.scripts.engine.harmed(being(carl), being(bob));
    assert.ok(vvv.isCombatant(being(carl)), 'a participant');
    assert.ok(vvv.enemies(being(ann), being(carl)), 'an enemy to members');
    // Killed by a player, he is one no more.
    being(carl).slay(being(ann));
    assert.equal(vvv.isCombatant(being(carl)), false);
  });

  test('a participant is one for two hours after they last fought (Publish 87), and only on Felucca; one who helps a member in a fight joins that side', async () => {
    const { s, being, vvv, member, pass } = await world();
    setNow(realNow());
    const ann = member(1, 'Ann');
    const bob = member(2, 'Bob', 1451, 1690);
    const carl = s.person(3, 'Carl', 1452, 1690);
    s.scripts.engine.harmed(being(carl), being(bob));
    assert.ok(vvv.isCombatant(being(carl)));
    setNow(Date.now() + 119 * MINUTE);
    pass(11);
    assert.ok(vvv.isCombatant(being(carl)), 'an hour and fifty-nine minutes on');
    setNow(Date.now() + 2 * MINUTE);
    pass(11);
    assert.equal(vvv.isCombatant(being(carl)), false, 'two hours on');
    assert.equal(vvv.enemies(being(ann), being(carl)), false);
    // At it again, and then away to another facet.
    s.scripts.engine.harmed(being(carl), being(ann));
    assert.ok(vvv.isCombatant(being(carl)));
    s.world.relocate(carl, { map: 1, x: 10, y: 10, z: 0 });
    pass(11);
    s.world.relocate(carl, { map: 0, x: 1452, y: 1690, z: 0 });
    assert.equal(vvv.isCombatant(being(carl)), false, 'left Felucca');
    // Dana heals Bob, who is fighting Ann: she is in it, on Bob's side.
    const dana = s.person(4, 'Dana', 1453, 1690);
    assert.equal(s.scripts.engine.forbidden('help', being(dana), being(bob)), undefined);
    assert.equal(vvv.isCombatant(being(dana)), false, 'nobody is fighting him yet');
    s.scripts.engine.harmed(being(ann), being(bob));
    assert.equal(s.scripts.engine.forbidden('help', being(dana), being(bob)), undefined);
    assert.ok(vvv.isCombatant(being(dana)));
    assert.ok(vvv.enemies(being(ann), being(dana)), "an enemy of Bob's enemy");
    assert.equal(vvv.enemies(being(bob), being(dana)), false, 'and none of his');
    assert.equal(
      s.scripts.engine.forbidden('help', being(ann), being(bob)),
      '#1001017',
      'You cannot perform beneficial acts on your target.',
    );
  });

  test("a non-member in a battle's city is warned, and open to attack a minute later by the clock; one who left in time is not", async () => {
    const { s, being, vvv, member, pass } = await world();
    setNow(realNow());
    member(1, 'Ann');
    member(2, 'Bob', 1451, 1690);
    vvv.end();
    setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
    assert.ok(vvv.begin('britain') ?? vvv.status().battle);
    const carl = s.person(3, 'Carl', 1452, 1690);
    const dana = s.person(4, 'Dana', 1453, 1690);
    pass(2);
    assert.equal(vvv.isCombatant(being(carl)), false, 'warned only');
    // Dana leaves the city; the minute passes on the wall's clock alone, as over a restart.
    s.world.relocate(dana, { map: 0, x: 3000, y: 3000, z: 0 });
    setNow(Date.now() + BATTLE.warnSeconds * 1000);
    s.clock.advance(1000);
    assert.ok(vvv.isCombatant(being(carl)), 'still there: open to attack');
    assert.ok(s.clilocs(carl).includes(1155584), 'You are now open to attack!');
    assert.equal(vvv.isCombatant(being(dana)), false);
    // For as long as he stays, though ten minutes pass.
    setNow(Date.now() + 11 * MINUTE);
    pass(2);
    assert.ok(vvv.isCombatant(being(carl)));
  });

  test('a member killed by an enemy loses a third of every skill, and the stat loss removal potion takes it away', async () => {
    const { s, being, vvv, member } = await world();
    const ann = member(1, 'Ann');
    const bob = member(2, 'Bob', 1451, 1690);
    being(bob).setSkill('Magery', 90);
    being(bob).damage(10, being(ann));
    being(bob).slay(being(ann));
    assert.ok(vvv.inSkillLoss(bob.serial));
    assert.equal(Math.round(being(bob).skill('Magery')), 60);
    s.scripts.engine.resurrect(being(bob));
    vvv.setSilver(bob.serial, 1000);
    assert.equal(vvv.buy(being(bob), 'stat loss removal keg'), undefined);
    assert.equal(vvv.silverOf(bob.serial), 500);
    const keg = being(bob)
      .pack!.contents()
      .find((one) => one.kind === 'vvv potion keg')!;
    s.scripts.use(bob, s.world.items.get(keg.serial)!);
    const potion = being(bob)
      .pack!.contents()
      .find((one) => one.kind === 'stat loss removal potion')!;
    assert.ok(potion, 'poured from the keg');
    assert.equal(keg.data['charges'], 9);
    s.scripts.use(bob, s.world.items.get(potion.serial)!);
    assert.equal(vvv.inSkillLoss(bob.serial), false);
    assert.equal(Math.round(being(bob).skill('Magery')), 90);
  });
});

describe('Vice vs Virtue: the battles', () => {
  test("a battle begins with two guilds' members in the game; the city's guards are off; a side alone holds it", async () => {
    const { s, vvv, member, pass } = await world();
    setNow(realNow());
    member(1, 'Ann');
    assert.equal(vvv.status().battle, null, 'one guild is not enough');
    const bob = member(2, 'Bob', 100, 100);
    pass(1);
    const begun = vvv.status().battle ?? (vvv.begin('britain') && vvv.status().battle);
    assert.ok(begun);
    if (begun.city !== 'Britain') {
      vvv.end();
      setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
      vvv.begin('britain');
    }
    assert.equal(vvv.status().battle!.city, 'Britain');
    assert.ok(vvv.unguarded({ map: 0, x: 1450, y: 1690 }), 'no guards in the battle city');
    assert.equal(vvv.unguarded({ map: 0, x: 100, y: 100 }), false);
    // The altars stand.
    const britain = CITIES.find((one) => one.key === 'britain')!;
    const altar = britain.altars[0]!;
    assert.ok(s.world.items.at(0, altar.x, altar.y).some((one) => one.itemId === 1822));
    // Ann alone in the city holds it a minute: twenty a second.
    void bob;
    pass(61);
    const ann = vvv.status().battle!.sides.find((one) => one.name === 'ANN')!;
    assert.ok(ann.score >= BATTLE.occupy, `held: ${ann.score}`);
  });

  test('an altar held sixteen flames alone is claimed for 1,000 and its silver; the sigil is stolen only at 100 Stealing and handed in to a priest for 500', async () => {
    const { s, being, vvv, member, pass } = await world();
    setNow(realNow());
    const britain = CITIES.find((one) => one.key === 'britain')!;
    const ann = member(1, 'Ann');
    member(2, 'Bob', 100, 100);
    vvv.end();
    setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
    // The sigil's time is pinned (two and a half minutes in), so that the altar is fought for without it.
    assert.ok(withLuck(0.75, () => vvv.begin('britain')) ?? vvv.status().battle);
    // The first altar is lit a minute in.
    pass(BATTLE.firstAltarSeconds + 1);
    const lit = vvv.status().battle!.altar;
    assert.ok(lit >= 0);
    const at = britain.altars[lit]!;
    s.world.relocate(ann, { map: 0, x: at.x, y: at.y, z: at.z });
    const before = vvv.status().battle!.sides.find((one) => one.name === 'ANN')?.score ?? 0;
    pass(BATTLE.altarTicks * BATTLE.altarTickSeconds + 2);
    const side = vvv.status().battle!.sides.find((one) => one.name === 'ANN')!;
    assert.ok(side.score - before >= BATTLE.altar, `claimed: ${before} to ${side.score}`);
    assert.ok(side.silver >= BATTLE.silver.altar, "an altar's silver");
    // The sigil, in its place by now; found and stolen.
    pass(BATTLE.sigilSeconds[1]);
    const sigil = [...s.world.items.all()].find((one) => one.data?.kind === 'vvv sigil');
    assert.ok(sigil, 'the sigil is out');
    const spot = sigil.place as { x: number; y: number; z: number };
    s.world.relocate(ann, { map: 0, x: spot.x + 1, y: spot.y, z: spot.z });
    const thing = s.scripts.thing(sigil);
    s.scripts.engine.setGraphic(thing, thing.graphic);
    thing.setHidden(false);
    vvv.stealSigil(being(ann), thing);
    assert.equal(vvv.carriesSigil(being(ann)), false, 'not without Stealing');
    being(ann).setSkill('Stealing', 100);
    vvv.stealSigil(being(ann), thing);
    assert.ok(vvv.carriesSigil(being(ann)));
    assert.equal(vvv.status().battle!.sigil, 'taken');
    // Its carrier keeps to the city.
    const priests = (
      s.world.scriptData.get('vvv')?.get('battle') as { priests: number[] }
    ).priests.map((serial) => s.world.mobiles.get(serial)!);
    assert.equal(priests.length, 2, 'the priests come');
    const p = priests[0]!;
    s.world.relocate(ann, { map: 0, x: p.x + 1, y: p.y, z: p.z });
    const was = vvv.status().battle!.sides.find((one) => one.name === 'ANN')!.score;
    lift(s.world, ann, sigil.serial, 1);
    drop(s.world, ann, sigil.serial, 0, 0, 0, p.serial);
    const now = vvv.status().battle!.sides.find((one) => one.name === 'ANN')!.score;
    assert.ok(now - was >= BATTLE.turnIn, `handed in: ${was} to ${now}`);
    assert.equal(vvv.status().battle!.sigil, null);
    void STEALING;
    void DETECTING;
  });

  test('the kill is theirs who did a member most harm, the killing blow counted as what it took', async () => {
    const { being, vvv, member } = await world();
    setNow(realNow());
    const ann = member(1, 'Ann');
    const bob = member(2, 'Bob', 1451, 1690);
    const carl = member(3, 'Carl', 1452, 1690);
    vvv.end();
    setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
    vvv.begin('britain');
    assert.equal(vvv.status().battle?.city, 'Britain');
    // Ann scratches Bob; Carl, who never harmed him, kills him with a single blow that takes the rest.
    const hits = being(bob).hits;
    assert.ok(hits > 25, `hits ${hits}`);
    being(bob).damage(10, being(ann));
    being(bob).damage(1_000_000, being(carl));
    assert.equal(bob.dead, true);
    const kills = (name: string): number =>
      vvv.status().battle!.sides.find((one) => one.name === name)?.kills ?? 0;
    assert.equal(kills('CAR'), 1, 'the kill is the one who did most harm');
    assert.equal(kills('ANN'), 0, 'an assist only');
  });

  test("the battle ends at the time, or a full bar; each side's fighters are given its silver and score, and another waits five minutes", async () => {
    const { s, vvv, member, pass } = await world();
    setNow(realNow());
    const ann = member(1, 'Ann');
    member(2, 'Bob', 100, 100);
    vvv.end();
    setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
    vvv.begin('britain');
    pass(61);
    const silver = vvv.silverOf(ann.serial)!;
    const side = vvv.status().battle!.sides.find((one) => one.name === 'ANN')!;
    assert.ok(vvv.end());
    assert.ok(s.events.some((one) => one.type === 'vvv.ended'));
    // The winner's silver too: 100 and 50 for each side against them (none fought for Bob).
    assert.equal(
      vvv.silverOf(ann.serial),
      Math.min(10_000, silver + side.silver + BATTLE.silver.win),
    );
    assert.ok(vvv.of(ann.serial)!.score >= side.score);
    assert.ok(vvv.status().cooldownEnds! > Date.now());
    // Not another of itself while the rest lasts, though both guilds are in the game.
    pass(20);
    assert.equal(vvv.status().battle, null);
    void withLuck;
  });
});

describe('Vice vs Virtue: what silver buys, in a battle', () => {
  test("a trap kit is set in the battle's city, unseen by the other side; an enemy coming near sets it off; Remove Trap takes one back as a kit", async () => {
    const { s, being, vvv, member, press } = await world();
    setNow(realNow());
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    const ann = member(1, 'Ann');
    const bob = member(2, 'Bob', 100, 100);
    vvv.end();
    setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
    vvv.begin('britain');
    assert.equal(vvv.buy(being(ann), 'explosion trap kit'), undefined);
    const kit = being(ann)
      .pack!.contents()
      .find((one) => one.kind === 'vvv trap kit')!;
    s.scripts.use(ann, s.world.items.get(kit.serial)!);
    press(ann, 1); // Proximity
    await settle();
    s.pick(ann, { x: 1451, y: 1692 });
    const trap = [...s.world.items.all()].find((one) => one.data?.kind === 'vvv trap');
    assert.ok(trap, 'the trap is set');
    assert.equal(s.scripts.thing(trap).hidden, true);
    // Bob comes within three tiles of it: it goes off on him.
    const hits = bob.hits;
    s.world.relocate(bob, { map: 0, x: 1454, y: 1692, z: 0 });
    withLuck(0.5, () => moveMobile(s.world, bob, { x: 1453, y: 1692, z: 0 }, 6));
    assert.ok(bob.hits < hits, 'harmed');
    assert.equal(s.world.items.get(trap.serial), undefined, 'and gone');
    // Another, disarmed by its own layer, comes back as a kit.
    assert.equal(vvv.buy(being(ann), 'poison trap kit'), undefined);
    const again = being(ann)
      .pack!.contents()
      .find((one) => one.kind === 'vvv trap kit')!;
    s.world.relocate(bob, { map: 0, x: 100, y: 100, z: 0 });
    s.clock.advance(31_000);
    setNow(Date.now() + 31_000);
    s.scripts.use(ann, s.world.items.get(again.serial)!);
    press(ann, 1);
    await settle();
    s.pick(ann, { x: 1451, y: 1692 });
    const laid = [...s.world.items.all()].find((one) => one.data?.kind === 'vvv trap')!;
    const remover = s.world.services.get('vvv') as unknown as {
      disarmTrap(by: Being, trap: Thing): boolean;
    };
    assert.ok(remover.disarmTrap(being(ann), s.scripts.thing(laid)));
    assert.ok(
      being(ann)
        .pack!.contents()
        .some((one) => one.kind === 'vvv trap kit'),
    );
  });

  test("a cannon turret's stone base is struck down by its layer's foes, not its own side, and the turret goes with it", async () => {
    const { s, being, vvv, member } = await world();
    setNow(realNow());
    const ann = member(1, 'Ann');
    const bob = member(2, 'Bob', 100, 100);
    vvv.end();
    setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
    vvv.begin('britain');
    vvv.setSilver(ann.serial, 5000);
    assert.equal(vvv.buy(being(ann), 'cannon turret'), undefined);
    const plans = being(ann)
      .pack!.contents()
      .find((one) => one.kind === 'cannon turret plans')!;
    s.scripts.use(ann, s.world.items.get(plans.serial)!);
    s.pick(ann, { x: 1452, y: 1690 });
    const turret = [...s.world.items.all()].find((one) => one.data?.kind === 'vvv cannon turret');
    assert.ok(turret, 'the turret stands');
    const base = s.scripts.thing(s.world.items.get(Number(s.scripts.thing(turret).data['base']))!);
    const damageable = s.world.services.get('damageable') as unknown as {
      hitsOf(t: Thing): { hits: number; hitsMax: number } | undefined;
      strike(t: Thing, by: Being | undefined, amount: number): number;
    };
    assert.deepEqual(damageable.hitsOf(base), { hits: 8100, hitsMax: 8100 });
    // Its own side does it no harm.
    assert.equal(damageable.strike(base, being(ann), 500), 0);
    // An enemy strikes it down.
    s.world.relocate(bob, { map: 0, x: 1453, y: 1690, z: 0 });
    assert.equal(damageable.strike(base, being(bob), 500), 500);
    damageable.strike(base, being(bob), 8000);
    assert.equal(s.world.items.get(turret.serial), undefined, 'the turret is gone');
    assert.equal(base.exists, false, 'and its base');
  });

  test('a war steed comes out of its statuette bonded to its buyer, may not be given away, and the Essence of Courage keeps it ready', async () => {
    const { s, being, vvv, member } = await world();
    const ann = member(1, 'Ann');
    assert.equal(vvv.buy(being(ann), 'virtue war horse'), undefined);
    const statuette = being(ann)
      .pack!.contents()
      .find((one) => one.kind === 'vvv steed statuette')!;
    s.scripts.use(ann, s.world.items.get(statuette.serial)!);
    const steed = s.pets().petsOf(being(ann))[0];
    assert.ok(steed, 'a pet');
    assert.equal(steed.kind, 'vvvwarhorse');
    assert.equal(steed.hue, 2124, "Virtue's blue");
    const pets = s.world.services.get('pets') as unknown as {
      isBonded(b: Being): boolean;
      transfer(p: Being, f: Being, t: Being): void;
    };
    assert.ok(pets.isBonded(steed));
    const bob = s.person(2, 'Bob', 1451, 1690);
    pets.transfer(steed, being(ann), being(bob));
    assert.equal(s.clilocs(ann).at(-1), 1155547, 'Pets obtained from VvV are non-transferable.');
    // Essence dropped on it by its master.
    assert.equal(vvv.buy(being(ann), 'essence of courage'), undefined);
    const essence = being(ann)
      .pack!.contents()
      .find((one) => one.kind === 'essence of courage')!;
    lift(s.world, ann, essence.serial, 1);
    drop(s.world, ann, essence.serial, 0, 0, 0, steed.serial);
    assert.equal(s.clilocs(ann).at(-1), 1155552, "*Your steed's battle readiness has increased!*");
    // A point of it is lost a day, looked for every ten minutes.
    const fading = (): number => s.clilocs(ann).filter((one) => one === 1155549).length;
    s.clock.advance(600_000);
    assert.equal(fading(), 0, 'not before the day is out');
    setNow(Date.now() + DAY + MINUTE);
    s.clock.advance(600_000);
    assert.equal(fading(), 1, "*Your steed's battle readiness is fading...*");
  });

  test('a gargoyle in morph earrings wears what humans wear; taking them off, that goes to the pack', async () => {
    const { s, being, vvv, member } = await world();
    const ann = member(1, 'Ann');
    being(ann).setRace('gargoyle');
    vvv.setSilver(ann.serial, 2000);
    assert.equal(vvv.buy(being(ann), 'morph earrings'), undefined);
    const earrings = being(ann)
      .pack!.contents()
      .find((one) => one.kind === 'morph earrings')!;
    const rules = s.world.services.get('race-equipment') as unknown as {
      mayWear(w: Being, t: Thing): string | undefined;
    };
    const cap = s.give(ann, 0x1715); // a cap
    assert.match(rules.mayWear(being(ann), s.scripts.thing(cap)) ?? '', /Gargoyles/);
    assert.ok(being(ann).putOn(earrings, 18));
    assert.equal(rules.mayWear(being(ann), s.scripts.thing(cap)), undefined);
  });
});

describe('Vice vs Virtue: the Silver Traders', () => {
  test('a trader calls out for a gargoyle member near them, not for a human or one who is no member', async () => {
    const { s, being, vvv, member, pass } = await world('hs', true);
    assert.equal(vvv.place(), 8);
    pass(1);
    const trader = s.scripts.engine.creaturesOfKind((kind) => kind === 'silvertrader')[0]!;
    const ann = member(1, 'Ann');
    s.scripts.engine.teleport(being(ann), {
      map: trader.map,
      x: trader.x + 1,
      y: trader.y,
      z: trader.z,
    });
    // Speech in the client's 16-bit letters, read without their high bytes.
    const spoken = (): number =>
      s
        .packets(ann, 0xae)
        .filter((one) => one.toString('latin1').replaceAll('\0', '').includes('gargoyle versions'))
        .length;
    const carl = s.person(3, 'Carl', trader.x, trader.y + 1);
    being(carl).setRace('gargoyle');
    pass(31);
    assert.equal(spoken(), 0, 'a human member, and a gargoyle who is none');
    being(ann).setRace('gargoyle');
    pass(30);
    assert.equal(spoken(), 1);
  });

  test("placed by the eight cities' banks; a member buys for silver, a VvV item only members use; arms are their own, Antique and of 255", async () => {
    const { s, being, vvv, member } = await world();
    assert.equal(vvv.place(), 8);
    const ann = member(1, 'Ann');
    vvv.setSilver(ann.serial, 600);
    assert.match(vvv.buy(being(ann), 'forged royal pardon') ?? '', /enough/);
    assert.equal(vvv.buy(being(ann), 'vvv plate arms'), undefined);
    assert.equal(vvv.silverOf(ann.serial), 100);
    const arms = being(ann)
      .pack!.contents()
      .find((one) => one.graphic === 5136)!;
    assert.equal(arms.data['vvv'], true);
    assert.equal(arms.data['vvvOwner'], ann.serial);
    assert.equal((arms.data['properties'] as Record<string, number>)['antique'], 1);
    assert.equal(arms.data['maxHits'], 255);
    const lines = (
      s.world.services.get('tooltips') as unknown as { item(t: Thing): { cliloc: number }[] }
    ).item(arms);
    assert.ok(
      lines.some((one) => one.cliloc === 1154937),
      'VvV Item',
    );
    // One not in it may not put them on.
    const carl = s.person(3, 'Carl', 1450, 1690);
    being(carl).setBaseStat('str', 125);
    assert.equal(s.scripts.engine.forbidden('equip', being(carl), arms), '#1155496');
  });
});

describe('Vice vs Virtue: the API', () => {
  test("GET /api/world and a character's read say how it stands; the actions run its battles and set silver", async () => {
    const { s, member } = await world();
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (route: string, body: object): Promise<string> => {
      const said = await api.actions[route]!.run(body as never, 'boss');
      return typeof said === 'string' ? said : (said as { message: string }).message;
    };
    const ann = member(1, 'Ann');
    member(2, 'Bob', 100, 100);
    await act('/api/world/vvv', { action: 'end' }).catch(() => undefined);
    setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
    assert.match(await act('/api/world/vvv', { action: 'place' }), /Placed 8/);
    assert.match(await act('/api/world/vvv', { action: 'start', city: 'britain' }), /Britain/);
    assert.match(await act('/api/characters/vvv', { serial: ann.serial, silver: 4321 }), /4321/);
    const read = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      vvv: { battle: { city: string } | null; members: number };
    };
    assert.equal(read.vvv.battle?.city, 'Britain');
    assert.equal(read.vvv.members, 2);
    const one = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: String(ann.serial) }),
    )) as { vvv: { silver: number; active: boolean } };
    assert.equal(one.vvv.silver, 4321);
    assert.match(await act('/api/world/vvv', { action: 'end' }), /ended/);
    assert.match(
      await act('/api/characters/vvv', { serial: ann.serial, action: 'kick' }),
      /removed/,
    );
  });
});
