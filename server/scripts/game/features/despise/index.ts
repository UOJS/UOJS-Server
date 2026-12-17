import {
  client,
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  ANKHS,
  AREAS,
  ARTIFACTS,
  BIND_MOST,
  BOSSES,
  BOSS_ENTRANCE,
  BOSS_SPOT,
  BOUNDS,
  CONSCRIPT_LEAST,
  DESPISE_KIND,
  DESPISE_SKILLS,
  GATES,
  KICK,
  MAX_POWER,
  SHOP,
  SPAWN_POWER,
  STRONGHOLDS,
  TIMES,
  TRAMMEL,
  TURNED_MAX_POWER,
  WISP_LEASH,
  WISP_SCALAR,
  WISP_SPOT,
  WISP_TALK,
  areaAt,
  artifactChance,
  huntsPlayer,
  karmaForKill,
  powerLabel,
  raisedTo,
  sideOfKarma,
  within,
  type Rect,
  type Side,
} from './_data.ts';
import {
  button,
  column,
  item,
  list,
  live,
  previews,
  sample,
  text,
  window,
  windowKind,
  type Laid,
} from '../../_ui/index.ts';

// ---- the mysterious wisp's shop -----------------------------------------------------------------

const SHOP_WINDOW = windowKind(0x7f6b, import.meta.url, "the mysterious wisp's shop");

/** A ware of the wisp's, as plain values: its serial (for its tooltip and the answer), picture, name, price and properties in words. */
interface Ware {
  serial: number;
  graphic: number;
  hue: number;
  name: string;
  price: number;
  about: string;
}
/** What the shop's buttons stand for: a ware bought, by its serial, or a page. */
type ShopPress = { buy: number } | { page: number };

/** The mysterious wisp's shop, at a page: the points they have, then each ware with its price and properties, over pages. */
function shopSheet(view: { points: number; wares: readonly Ware[] }, page = 0): Laid<ShopPress> {
  return window<ShopPress>(
    { title: 'The Mysterious Wisp', width: 420, kind: SHOP_WINDOW, gap: 'm' },
    text(`You have ${view.points} Dungeon Crystal Points of Despise.`, {
      tone: 'gold',
      wrap: true,
    }),
    list<Ware, ShopPress>({
      items: view.wares,
      page,
      perPage: 5,
      gap: 'm',
      pager: { turn: (to) => ({ page: to }) },
      row: (ware) => [
        item(ware.graphic, { box: [48, 48], hue: ware.hue, properties: ware.serial }),
        column(
          { gap: 'xs', grow: 1 },
          text(ware.name, { crop: true, width: 'grow' }),
          text(`${ware.price} points`, ware.price > view.points ? { tone: 'bad' } : {}),
          text(ware.about, { wrap: true, maxLines: 3, tone: 'muted' }),
        ),
        button<ShopPress>({ buy: ware.serial }, { label: 'Buy' }),
      ],
      empty: text('The wisp has nothing to sell.', { tone: 'muted' }),
    }),
  );
}

const sampleWares = (count: number): Ware[] =>
  sample.goods(count).map((good, i) => ({
    serial: 0x40000200 + i,
    graphic: good.graphic,
    hue: good.hue,
    name: good.name,
    price: good.price,
    about:
      i % 2 === 0
        ? 'Hit Chance Increase 10, Spell Channeling, Swing Speed Increase 20, Luck 80'
        : 'Lower Mana Cost 8',
  }));

previews(
  'despise mysterious wisp',
  {
    'a few wares': () => shopSheet({ points: 400, wares: sampleWares(3) }),
    'many wares, the last page': () => shopSheet({ points: 40, wares: sampleWares(17) }, 9),
    'nothing for sale': () => shopSheet({ points: 0, wares: [] }),
  },
  {
    description:
      "Despise's mysterious wisp: its wares, priced in Dungeon Crystal Points, each bought with a press.",
    file: import.meta.url,
  },
);

/**
 * Despise's revamp, from High Seas on (Publish 78, 31 August 2012: "Note
 * that this new content is on Trammel only"). "The top two levels of the
 * dungeon are now aligned to Good and Evil and are at war"; players take a
 * side, possess its creatures with wisp orbs and grow them into an army,
 * and "The strongest army will periodically be transported to the Final
 * Battle in the depths of Despise."
 *
 * - **The levels**: the way in, the good level, the evil level and the
 *   depths (each its own part of Trammel's Despise). Recall leaves them;
 *   nothing recalls, gates or marks into them. No pet or summoned creature
 *   but the armies' may pass the way in (a pet is sent out to it, 1153192;
 *   what is summoned is dispelled, 1153193); nobody goes into the depths
 *   without a wisp orb (sent back, 1153347). One who dies in the depths is
 *   put back at the way in with their body, and their creature dies.
 * - **The armies**: eight kinds a side (game/creatures/monsters/beasts/),
 *   each of a power, one to five on the upper levels and four to eight in
 *   the depths, by which its stats, hit points and skills are made; good
 *   ones are innocent, evil ones murderers, and they give no fame or karma.
 *   Wild, the good go for players of less than 1,000 karma, the evil for
 *   those of 1,000 or more ("Negative karma inhabitants of Despise will no
 *   longer aggress onto negative karma players"), and for the other side's
 *   creatures; the prometheoid and the fairy heal their own side (and
 *   players of their karma), the phantom and the silenii play discord.
 * - **The wisp orb** (game/features/despise/items.ts): from the stone ankh of one's
 *   side (karma above nothing for the good, below for the evil: 1153350),
 *   one to a player (1153357, 1153355). Aimed at a wild creature of power
 *   five or less (1153336, 1153287, 1153286) it possesses it (1153276,
 *   1153295): it follows its anchor (the owner, another, a thing or a spot,
 *   1153280) on a short leash or a long (one tile or ten, 1153278: aim the
 *   orb at itself), defending its master or, aggressive, going for the
 *   other side's creatures and the overlord (1153279: aim at the creature).
 *   Its Release (1153284) frees it; Conscript (1153285) enlists it, of the
 *   orb's side and power four or more (1153311, 1153310). The orb is lost
 *   if its owner's karma turns (1153313) or they leave Despise (1153233).
 * - **Growth**: a wild creature slain there credits the possessed creature
 *   that did it most harm: karma, a tenth of the victim's by the share of
 *   its health done (1153281, 1153282); progress, the victim's power, a
 *   new power reached when progress comes to the creature's own (1153294),
 *   its stats, hit points and skills raised, its resistances five to
 *   fifteen each (to 80), a hard hitter's blows a point harder a third of
 *   the time; and its master eight to ten putrid hearts for each of the
 *   victim's power. Its most is ten, or fifteen once its karma has turned it
 *   to the other side (1153293), and grown so far it grows no more
 *   (1153309).
 * - **The Call to Arms**: each minute, once five have passed since the
 *   last, the conscripted creatures' power (each its power squared) is
 *   summed by side; the stronger (a tie by chance) is called (sound 0x66C;
 *   1153332, 1153337 or 1153338; the rest 1153334). "Conscriptions will only
 *   be accepted for one minute after the Call to Arms"; then the other
 *   side's overlord rises in the depths, the depths' spawns of his side are
 *   made afresh, those already there are sent to their stronghold
 *   (1153346), and the conscripted are carried with their creatures to the
 *   depths' lake (1153280, then 1153339, 1153340, 1153341). Adrian the
 *   Glorious Lord or Andros the Dread Lord: only possessed creatures harm
 *   him; his lieutenant, a wisp summoned five seconds after he rises and
 *   forty to sixty after it falls ("a leash on their wisp lieutenants": it
 *   keeps within ten tiles), makes his harm a third more and what he takes a
 *   third less. Ninety minutes to slay him, "a 5 minutes notification
 *   before the Doom Spell", which then slays everyone left in the depths
 *   (1153348). Slain, "Players will now be given 5 minutes to loot"
 *   (1153343), then all are sent to their stronghold. Each who fought him
 *   (by their creature) has five in a hundred, one more for each 180 luck to
 *   fifteen, of one of his artifacts (1153440).
 * - **Putrid hearts** ("the Dungeon Crystals of Despise"): a point each
 *   (1153423), spent with the mysterious wisp by the dungeon's entrance
 *   (its Shop, 1150143): fourteen to twenty magic arms and jewels at a time,
 *   restocked every 45 to 65 minutes, three to five properties of 40 to 100
 *   in a hundred (a sixth one time in twenty of the fifths), or one time in
 *   ten a generated thing of a budget of 500 to 860, each priced 31.5 a
 *   point of its weight (1153425, 1153427).
 *
 * Not copied: a creature's power past its most; the depths' spawns no more
 *   made afresh after the first battle; fame and karma of 500 whatever the
 *   power; a defender going for the farthest of those at its master; an
 *   aggressive one going for its own side; the shop's restock times lost at
 *   a restart and its budget drawn twice; a player of exactly 1,000 karma
 *   the enemy of both sides; the evil stronghold on the good level; the
 *   transport two minutes after a call that says one; no Doom; a Call to
 *   Arms sounded with no army at all; the possessed creatures taken away the
 *   moment the overlord falls. Left out: Publish 78.1's retaliatory harm and
 *   the possessed creatures' bonus against players, which give no numbers.
 *
 * Told: despise.orb, .bound, .released, .power, .called, .battle, .slain,
 * .doom, .artifact, .bought. Kept: the orbs, the battle, the shop, the
 * fixtures placed. Offered as "despise".
 */

const Noto = client.noto;
const FAME_KARMA = 500;
const PERCEPTION = 10;
/** How long a possessed creature waits for a master who has left the game, in seconds. */
const MASTER_AWAY = 10 * 60;
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
const other = (side: Side): Side => (side === 'good' ? 'evil' : 'good');

type Leash = 'short' | 'long';
type Aggression = 'defensive' | 'aggressive';
type Anchor = { serial: number } | { x: number; y: number };

interface OrbData {
  owner: number;
  side: Side;
  pet?: number;
  anchor?: Anchor;
  leash: Leash;
  aggression: Aggression;
  conscripted?: boolean;
}

interface Growth {
  side: Side;
  power: number;
  maxPower: number;
  progress: number;
  karma: number;
  damage: number;
  resists: Record<string, number>;
}

interface Battle {
  phase: 'muster' | 'battle' | 'cleanup';
  /** The side called to battle; the overlord is the other side's. */
  side: Side;
  /** When the muster ends, the battle runs out, or the field is cleared. */
  until: number;
  transport: number[];
  boss?: number;
  warned?: boolean;
  /** Who fought him, by their creatures: their serials. */
  fighters?: number[];
}

interface Placed {
  ankhs: number[];
  scenery: number[];
  gates: number[];
  stock?: number;
  spawner?: number;
}

interface Fame {
  karmaOf(who: Being): number;
}
interface Barding {
  perform(bard: Being, skill: 'discordance', target: Being): boolean;
  inDiscord(target: Being): boolean;
}
interface CreaturesService {
  approach(self: Creature, target: Being | Spot, running?: boolean): boolean;
  clearSpawner?(id: number): void;
}
interface Combat {
  canFight(a: Being, b: Being): boolean;
}
interface MagicItems {
  make(
    into: Thing,
    magic: { properties: number; intensity: readonly [number, number] },
  ): Thing | undefined;
  enchant(
    thing: Thing,
    kind: string,
    magic: { properties: number; intensity: readonly [number, number] },
    luck?: number,
    crafted?: boolean,
  ): void;
  kindOf(thing: Thing): string | undefined;
}
interface LootRevamp {
  generate(thing: Thing, options: { budget: number; exact?: boolean }): void;
  clear(thing: Thing): void;
  luckOf(who: Being): number;
}
interface ItemProperties {
  describe(thing: Thing): string;
}

export interface Despise {
  /** A creature of the armies has come into the world: its power and what it is made of. */
  made(self: Creature): void;
  /** As one of the armies thinks: healing, discord, and going for the other side. */
  wildThink(self: Creature): void;
  /** A possessed creature's turn (the creatures system asks, by its `steeredBy`). */
  steer(self: Creature): number | undefined;
  bossThink(self: Creature): void;
  wispThink(self: Creature): void;
  wispTalk(wisp: Being, by: Being): void;
  wispHeard(wisp: Being, by: Being, text: string): void;
  useOrb(orb: Thing, by: Being): void;
  orbLost(orb: Thing, by: Being): void;
  orbTooltip(orb: Thing): readonly TooltipLine[];
  useHearts(hearts: Thing, by: Being): void;
  useAnkh(ankh: Thing, by: Being): void;
  stepGate(gate: Thing, who: Being): void;
  /** Someone's Dungeon Crystal Points of Despise. */
  points(who: Being): number;
  /**
   * Gives someone so many Dungeon Crystal Points of Despise (or takes them, for a number below
   * nothing, never below none), as a quest's reward does: what they have then. The one place their
   * points are written; nothing is said to them.
   */
  addPoints(who: Being, amount: number): number;
  /** Putrid hearts for someone, onto their pile. */
  giveHearts(to: Being, amount: number): void;
  /** How many hearts a pile holds. */
  heartsIn(hearts: Thing): number;
  /** A creature's power, side and growth, if it is one of the armies. */
  growthOf(who: Being): Growth | undefined;
  /** Binds a creature to an orb, as the orb's aim does (no checks): for staff and tests. */
  bind(orb: Thing, creature: Creature): void;
  conscript(orb: Thing, by: Being): void;
  release(orb: Thing): void;
  /** A kill credited to a possessed creature, as a death in Despise does. */
  credit(victim: Being, killer: Being, harm: number): void;
  /** The Call to Arms now, whatever the time. */
  callToArms(): string;
  showShop(wisp: Being, by: Being): void;
  /** Buys one of the wisp's things, by its serial, for its price in points. */
  buy(by: Being, serial: number): void;
  /** What the wisp has for sale now, each with its price. */
  stock(): Thing[];
  travelForbidden(how: string, spot: Spot): string | undefined;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  beingTooltip(who: Being): readonly TooltipLine[];
  generate(): number;
  remove(): number;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  status(): Record<string, unknown>;
  describe(saved: Readonly<Record<string, unknown>>): { crystals: number };
}

export default system(
  'despise',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    forbid,
    adjust,
    onHurt,
    onDeath,
    onArrive,
    onLogin,
    onLogout,
    command,
  }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const now = (): number => engine.now();
    /** Seconds by the real clock, for the times that are kept: the game's own clock begins again when the shard does. */
    const clock = (): number => Date.now() / 1000;
    const fame = () => use<Fame>('fame');
    const karmaOf = (who: Being): number =>
      who.isPlayer ? (fame()?.karmaOf(who) ?? Number(who.saved['karma'] ?? 0)) : 0;
    const despiseArea = (who: { map: number; x: number; y: number }): ReturnType<typeof areaAt> =>
      who.map === TRAMMEL && within(BOUNDS, who.x, who.y)
        ? areaAt(who.map, who.x, who.y)
        : undefined;

    // ---- creatures ------------------------------------------------------------------------------

    const growthOf = (who: Being): Growth | undefined =>
      who.isPlayer ? undefined : (who.data['despise'] as Growth | undefined);
    const ownerOf = (who: Being): Being | undefined => {
      const serial = who.data['boundTo'];
      return typeof serial === 'number' ? shard.being(serial) : undefined;
    };
    const bossSide = (who: Being): Side | undefined =>
      who.kind === BOSSES.good.kind ? 'good' : who.kind === BOSSES.evil.kind ? 'evil' : undefined;
    const isBoss = (who: Being): boolean => !who.isPlayer && bossSide(who) !== undefined;

    function made(self: Creature): void {
      const kind = DESPISE_KIND.get(self.kind);
      if (!kind || self.data['despise']) return;
      const area = despiseArea(self);
      const range = area === 'lower' ? SPAWN_POWER.lower : SPAWN_POWER.upper;
      const power = between(range[0], range[1]);
      // What it is made of at the first: its kind's ranges, its hit points a third to three fifths more than its strength.
      const str = between(kind.str[0], kind.str[1]);
      self.setRawStat('str', str);
      self.setRawStat('dex', between(kind.dex[0], kind.dex[1]));
      self.setRawStat('int', between(kind.int[0], kind.int[1]));
      self.setHitsMax(str + Math.trunc((str * between(35, 60)) / 100));
      self.setHits(self.hitsMax);
      for (const skill of DESPISE_SKILLS) self.setSkill(skill, between(80, 130));
      const growth: Growth = {
        side: kind.side,
        power: 1,
        maxPower: MAX_POWER,
        progress: 0,
        karma: 0,
        damage: 0,
        resists: {},
      };
      self.data['despise'] = growth;
      self.data['noFameAward'] = true;
      setPower(self, growth, power, false);
      growth.karma = (kind.side === 'good' ? 1 : -1) * growth.power * FAME_KARMA;
      standing(self, growth);
    }

    /** Its standing by its side: the good innocent, the evil murderers. */
    function standing(self: Being, growth: Growth): void {
      self.data['notoriety'] = growth.side === 'evil' ? Noto.murderer : Noto.innocent;
    }

    /** Raises a creature to a power, at most its most, its stats, hit points and skills with it. */
    function setPower(self: Being, growth: Growth, power: number, shown = true): void {
      const to = Math.min(growth.maxPower, power);
      if (to <= growth.power && growth.power > 1) return;
      growth.power = Math.max(growth.power, to);
      const raised = raisedTo(growth.power, growth.maxPower);
      for (const skill of DESPISE_SKILLS) {
        const base = self.baseSkill(skill);
        if (base <= 0 || base >= raised.skillMost) continue;
        const toRaise = raised.skill + between(-5, 5);
        if (toRaise > base) self.setSkill(skill, Math.min(raised.skillMost, toRaise));
      }
      for (const stat of ['str', 'dex', 'int'] as const) {
        const toRaise = raised[stat] + between(-5, 5);
        if (toRaise > self.rawStats[stat])
          self.setRawStat(stat, Math.min(raised.stats[stat], toRaise));
      }
      const hits = raised.hits + between(-5, 5);
      if (hits > self.hitsMax) self.setHitsMax(Math.min(raised.stats.hits, hits));
      const kind = DESPISE_KIND.get(self.kind);
      if (kind?.raiseDamage && Math.random() < 0.33) {
        const [lowMost, highMost] = kind.damageMost ?? [12, 17];
        // From its first blows of 8 to 13.
        const [low, high] = [8, 13];
        if (low + growth.damage < lowMost || high + growth.damage < highMost) {
          growth.damage++;
          (self as Creature).setBoost?.({
            ...((self as Creature).boost ?? {}),
            damage: growth.damage,
          });
        }
      }
      if (shown) {
        self.effect(0x373a, { speed: 10, duration: 30 });
        self.sound(0x209);
      }
    }

    /** Its resistances, five to fifteen more each, to eighty. */
    function hardenResists(self: Being, growth: Growth): void {
      const mod = self.resistMod('despise') ?? {};
      const next: Record<string, number> = {};
      for (const kind of ['physical', 'fire', 'cold', 'poison', 'energy'] as const) {
        const own = self.resists[kind] - (mod[kind] ?? 0);
        const total = Math.min(80, self.resists[kind] + between(5, 15));
        next[kind] = Math.max(0, total - own);
      }
      growth.resists = next;
      self.setResistMod('despise', next);
    }

    // Who has harmed each of the armies, by the possessed creatures that did it.
    const harmDone = new Map<number, Map<number, number>>();
    /** Their hit points when last hurt: what the blow that kills one takes. */
    const lastHits = new Map<number, number>();
    onHurt((who, by, amount) => {
      harmedOne(who, by, amount);
      if (growthOf(who) || isBoss(who)) lastHits.set(who.serial, who.hits);
    });
    function harmedOne(who: Being, by: Being | undefined, amount: number): void {
      if (!by || amount <= 0 || by.isPlayer) return;
      if (!growthOf(who) && !isBoss(who)) return;
      const done = harmDone.get(who.serial) ?? new Map<number, number>();
      done.set(by.serial, (done.get(by.serial) ?? 0) + amount);
      harmDone.set(who.serial, done);
      // Whoever fought the overlord, by their creature, is kept with the battle: over a restart, and
      // though the creature dies or is let go before he falls.
      const owner = ownerOf(by);
      const battle = isBoss(who) ? battleOf() : undefined;
      if (
        owner?.isPlayer &&
        battle?.boss === who.serial &&
        !battle.fighters?.includes(owner.serial)
      )
        saveBattle({ ...battle, fighters: [...(battle.fighters ?? []), owner.serial] });
    }
    every(60, () => {
      for (const serial of harmDone.keys()) if (!shard.being(serial)) harmDone.delete(serial);
      for (const serial of lastHits.keys()) if (!shard.being(serial)) lastHits.delete(serial);
    });

    /** A wild creature's death in Despise, credited to the possessed creature that did it most harm. */
    function credit(victim: Being, killer: Being, harm: number): void {
      const growth = growthOf(killer);
      const lost = growthOf(victim);
      const owner = ownerOf(killer);
      if (!growth || !lost) return;
      const karma = karmaForKill(lost.karma, harm, victim.hitsMax);
      const before = growth.side;
      growth.karma += karma;
      owner?.tellCliloc(karma > 0 ? 1153281 : 1153282); // Your possessed creature has gained karma! / ... lost karma!
      if (growth.power < growth.maxPower) {
        const power = growth.power;
        growth.progress += lost.power;
        if (growth.progress >= growth.power) {
          setPower(killer, growth, growth.power + 1);
          hardenResists(killer, growth);
          growth.progress = 0;
        }
        if (growth.power > power) {
          owner?.tellCliloc(1153294, undefined, { args: killer.name }); // ~1_NAME~ has achieved a new threshold in power!
          engine.announce('despise.power', {
            creature: killer.kind,
            serial: killer.serial,
            power: growth.power,
            ...(owner ? engine.describe(owner) : {}),
          });
        }
      } else owner?.tellCliloc(1153309); // Your controlled creature cannot gain further power.
      const side = sideOfKarma(growth.karma);
      if (side && side !== before) {
        growth.side = side;
        standing(killer, growth);
        if (growth.maxPower < TURNED_MAX_POWER) {
          growth.maxPower = TURNED_MAX_POWER;
          owner?.tellCliloc(1153293, undefined, { args: killer.name }); // ~1_NAME~ is growing in strength.
          killer.effect(0x373a, { speed: 10, duration: 30 });
          killer.sound(0x209);
        }
      }
      if (owner && !owner.dead) giveHearts(owner, between(lost.power * 8, lost.power * 10));
    }

    onDeath((victim, killer) => {
      if (!hs()) return;
      if (victim.isPlayer) return playerDied(victim);
      // The blow that killed it is harm done too: what it had left when last hurt.
      harmedOne(
        victim,
        killer,
        use<{ killingBlow(victim: Being): number | undefined }>('combat')?.killingBlow(victim) ??
          lastHits.get(victim.serial) ??
          victim.hitsMax,
      );
      lastHits.delete(victim.serial);
      const growth = growthOf(victim);
      if (growth) {
        const orb = orbOfPet(victim);
        if (orb) unbind(orb, false);
        else if (despiseArea(victim)) {
          // The possessed creature that did it most harm.
          let best: { who: Being; harm: number } | undefined;
          for (const [serial, harm] of harmDone.get(victim.serial) ?? []) {
            const who = shard.being(serial);
            if (!who || who.dead || !ownerOf(who) || !growthOf(who)) continue;
            if (!best || harm > best.harm) best = { who, harm };
          }
          if (best && best.harm > 0) credit(victim, best.who, best.harm);
        }
      }
      const battle = battleOf();
      // By his kind too, as a kept serial should be found.
      if (battle?.boss === victim.serial && isBoss(victim)) bossSlain(victim, battle);
      harmDone.delete(victim.serial);
      if (victim.data['despiseWispOf'] !== undefined) {
        const boss = shard.being(Number(victim.data['despiseWispOf']));
        if (boss) boss.data['wispAt'] = now() + between(TIMES.wispAgain[0], TIMES.wispAgain[1]);
      }
    });

    const combat = () => use<Combat>('combat');
    const creatures = () => use<CreaturesService>('creatures');

    /** Whether one of the armies is the enemy of someone: the other side's creatures; players by their karma. */
    function enemies(self: Being, target: Being, growth: Growth): boolean {
      if (target.dead || target.is(self)) return false;
      if (isBoss(target)) return bossSide(target) !== growth.side;
      const theirs = growthOf(target);
      if (theirs) return theirs.side !== growth.side;
      if (target.isPlayer) return huntsPlayer(growth.side, karmaOf(target));
      return false;
    }

    function wildThink(self: Creature): void {
      if (!hs()) return;
      const growth = growthOf(self);
      if (!growth) return;
      const kind = DESPISE_KIND.get(self.kind);
      const at = now();
      // A healer: one of its side (or a player of its karma) at or below its threshold, within eight.
      if (kind?.heals !== undefined && at >= Number(self.data['nextHeal'] ?? 0)) {
        const hurt = engine
          .beingsNear(self, 8)
          .filter(
            (one) =>
              !one.dead &&
              one.hits <= one.hitsMax * kind.heals! &&
              (growthOf(one)?.side === growth.side ||
                (one.isPlayer && sideOfKarma(karmaOf(one)) === growth.side)),
          );
        if (hurt.length > 0) {
          const one = pick(hurt);
          one.heal(between(Math.max(10, growth.power * 3), Math.max(25, growth.power * 5)));
          one.effect(0x376a, { speed: 9, duration: 32 });
          one.sound(0x202);
          self.data['nextHeal'] = at + between(20 - growth.power, 30 - growth.power);
        } else self.data['nextHeal'] = at + 5;
      }
      // A bard: discord on the nearest foe not yet in it.
      if (kind?.discords && self.ready('discord', 10)) {
        const barding = use<Barding>('barding');
        const bound = ownerOf(self) !== undefined;
        const foe = engine
          .beingsNear(self, PERCEPTION)
          .find(
            (one) =>
              !one.dead &&
              !barding?.inDiscord(one) &&
              (isBoss(one) ||
                (growthOf(one) !== undefined && growthOf(one)!.side !== growth.side) ||
                (!bound &&
                  one.isPlayer &&
                  one.staffRank === 0 &&
                  sideOfKarma(karmaOf(one)) === other(growth.side))),
          );
        if (foe) barding?.perform(self, 'discordance', foe);
      }
      if (ownerOf(self) !== undefined || self.fighting) return;
      // Wild: the other side's creatures within its sight.
      const foe = engine
        .beingsNear(self, PERCEPTION)
        .find(
          (one) =>
            !one.isPlayer &&
            growthOf(one) !== undefined &&
            enemies(self, one, growth) &&
            self.lineTo(one) &&
            combat()?.canFight(self, one) !== false,
        );
      if (foe) self.attack(foe);
    }

    // A wild one goes for only the players its side hunts, unless they have quarrelled with it.
    forbid('harm', (by, target) => {
      if (!target.isPlayer || by.isPlayer) return undefined;
      const growth = growthOf(by);
      if (!growth || ownerOf(by) !== undefined) return undefined;
      if (enemies(by, target, growth) || by.quarrels.aggressors.has(target.serial))
        return undefined;
      return true;
    });

    // The overlords: only the possessed creatures harm them, and a lieutenant at hand makes them harder and harder-hitting.
    adjust('harm', (target, from, damage) => {
      if (!hs()) return undefined;
      if (isBoss(target)) {
        if (!from || from.isPlayer || !growthOf(from)) return 0;
        return wispAlive(target) ? Math.round(damage * (1 - WISP_SCALAR)) : damage;
      }
      if (from && isBoss(from) && wispAlive(from)) return Math.round(damage * (1 + WISP_SCALAR));
      return undefined;
    });
    const wispAlive = (boss: Being): boolean => {
      const wisp = boss.data['wisp'];
      const one = typeof wisp === 'number' ? shard.being(wisp) : undefined;
      return one !== undefined && !one.dead;
    };

    // ---- the orbs --------------------------------------------------------------------------------

    const orbSerials = (): number[] => store.get<number[]>('orbs') ?? [];
    const orbData = (orb: Thing): OrbData | undefined =>
      orb.data['despiseOrb'] as OrbData | undefined;
    const setOrb = (orb: Thing, data: OrbData): void => {
      orb.set('despiseOrb', data);
      orb.setHue(orbHue(orb, data));
    };
    const orbs = (): Thing[] =>
      orbSerials().flatMap((serial) => {
        const one = shard.thing(serial);
        return one?.exists && orbData(one) ? [one] : [];
      });
    const orbOf = (who: Being): Thing | undefined =>
      orbs().find((one) => orbData(one)?.owner === who.serial);
    const orbOfPet = (pet: Being): Thing | undefined => {
      const serial = pet.data['despiseOrb'];
      const orb = typeof serial === 'number' ? shard.thing(serial) : undefined;
      return orb?.exists && orbData(orb)?.pet === pet.serial ? orb : undefined;
    };
    const petOf = (orb: Thing): Creature | undefined => {
      const serial = orbData(orb)?.pet;
      const pet = serial !== undefined ? (shard.being(serial) as Creature | undefined) : undefined;
      // Its creature knows the orb too: one let go of, or slain, is the orb's no more. A bound
      // creature is saved, and still bound after a restart; its master not back in the game ten
      // minutes on, it is its own again (steer).
      return pet && !pet.dead && !pet.gone && pet.data['despiseOrb'] === orb.serial
        ? pet
        : undefined;
    };

    /** The orb's colour by its creature's state, and by what is set on it. */
    function orbHue(orb: Thing, data: OrbData): number {
      // Only a creature that knows the orb (petOf).
      const pet = petOf(orb);
      if (!pet) return 1910;
      if (pet.fighting) return 1931;
      const anchor = anchorSpot(data);
      if (anchor && pet.distanceTo(anchor) > leashOf(data) + 1) return 1912;
      return data.aggression === 'aggressive' ? 1914 : 1917;
    }
    const leashOf = (data: OrbData): number => (data.leash === 'long' ? 10 : 1);
    function anchorSpot(data: OrbData): Spot | undefined {
      const anchor = data.anchor ?? { serial: data.owner };
      if ('serial' in anchor) {
        const being = shard.being(anchor.serial);
        if (being) return { map: being.map, x: being.x, y: being.y, z: being.z };
        const thing = shard.thing(anchor.serial);
        const at = thing?.holder ?? thing?.spot;
        return at
          ? { map: thing?.holder?.map ?? thing?.map ?? TRAMMEL, x: at.x, y: at.y }
          : undefined;
      }
      return { map: TRAMMEL, x: anchor.x, y: anchor.y };
    }
    function anchorName(data: OrbData): string {
      const anchor = data.anchor ?? { serial: data.owner };
      if (!('serial' in anchor)) return `${anchor.x}, ${anchor.y}`;
      return shard.being(anchor.serial)?.name ?? shard.thing(anchor.serial)?.name ?? '';
    }

    function giveOrb(by: Being, side: Side): Thing | undefined {
      const orb = by.give('wisp orb', 1);
      if (!orb) return undefined;
      setOrb(orb, { owner: by.serial, side, leash: 'short', aggression: 'defensive' });
      store.set('orbs', [
        ...orbSerials().filter((serial) => shard.thing(serial)?.exists),
        orb.serial,
      ]);
      engine.announce('despise.orb', { ...engine.describe(by), side });
      return orb;
    }

    function removeOrb(orb: Thing, cliloc?: number): void {
      const data = orbData(orb);
      if (data) {
        unbind(orb, false);
        if (cliloc) shard.being(data.owner)?.tellCliloc(cliloc);
      }
      store.set(
        'orbs',
        orbSerials().filter((serial) => serial !== orb.serial),
      );
      orb.remove();
    }

    function useAnkh(ankh: Thing, by: Being): void {
      if (!hs() || by.dead) return;
      const spot = ankh.spot;
      if (spot && by.distanceTo({ map: ankh.map ?? TRAMMEL, ...spot }) > 3)
        return by.tellCliloc(500295); // You are too far away to do that.
      if (orbOf(by)) return by.tellCliloc(1153357); // You can only have one wisp orb at a time.
      const side = ankh.data['side'] as Side | undefined;
      const karma = karmaOf(by);
      if (!side || (side === 'good' ? karma <= 0 : karma >= 0)) return by.tellCliloc(1153350); // Your karma does not match...
      if (giveOrb(by, side)) by.tellCliloc(1153355); // You have received a wisp orb.
    }

    /** The orb no longer answers one whose karma has turned: it is gone. */
    function alignmentHolds(orb: Thing, by: Being): boolean {
      const data = orbData(orb);
      if (!data) return false;
      if (sideOfKarma(karmaOf(by)) === data.side) return true;
      removeOrb(orb, 1153313); // The Wisp Orb no longer answers you...
      return false;
    }

    function useOrb(orb: Thing, by: Being): void {
      if (!hs()) return;
      const data = orbData(orb);
      if (!data || data.owner !== by.serial) return by.tellCliloc(500447); // That is not accessible.
      if (!alignmentHolds(orb, by)) return;
      const pet = petOf(orb);
      by.tellCliloc(pet ? 1153277 : 1153274);
      by.pickThen((picked) => {
        const now = orbData(orb);
        if (!picked || !now || !orb.exists) return;
        const mine = petOf(orb);
        // The orb reaches eight tiles (what is carried lies nowhere, and is in reach).
        const aimed =
          picked.being ?? picked.thing?.spot ?? (picked.thing ? undefined : picked.spot);
        if (aimed && by.distanceTo(aimed) > 8) return by.tellCliloc(500446); // That is too far away.
        if (picked.being) {
          const target = picked.being;
          if (!mine && growthOf(target)) {
            if (ownerOf(target)) return by.tellCliloc(1153287); // That creature is already controlled.
            if (growthOf(target)!.power > BIND_MOST) return by.tellCliloc(1153336); // That creature is too powerful.
            bind(orb, target as Creature);
            by.tellCliloc(1153276); // Your Wisp Orb takes control of the creature!
            by.tellCliloc(1153295, target, { args: by.name }); // * This creature is now under the control of ~1_NAME~ *
            return;
          }
          if (!mine && !target.isPlayer && !target.is(by)) return by.tellCliloc(1153286); // That is not a creature of Despise.
          if (mine && target.is(mine)) {
            const aggression: Aggression =
              now.aggression === 'defensive' ? 'aggressive' : 'defensive';
            setOrb(orb, { ...now, aggression });
            return by.tellCliloc(1153279, undefined, {
              args: `#${aggression === 'defensive' ? 1153269 : 1153270}`,
            });
          }
          setOrb(orb, { ...now, anchor: { serial: target.serial } });
          return by.tellCliloc(1153280, undefined, { args: target.is(by) ? 'You!' : target.name });
        }
        if (picked.thing?.serial === orb.serial) {
          const leash: Leash = now.leash === 'short' ? 'long' : 'short';
          setOrb(orb, { ...now, leash });
          return by.tellCliloc(1153278, undefined, {
            args: `#${leash === 'short' ? 1153262 : 1153263}`,
          });
        }
        if (picked.thing) {
          setOrb(orb, { ...now, anchor: { serial: picked.thing.serial } });
          return by.tellCliloc(1153280, undefined, { args: picked.thing.name });
        }
        if (picked.spot) {
          setOrb(orb, { ...now, anchor: { x: picked.spot.x, y: picked.spot.y } });
          return by.tellCliloc(1153280, undefined, { args: `${picked.spot.x}, ${picked.spot.y}` });
        }
      });
    }

    function bind(orb: Thing, creature: Creature): void {
      const data = orbData(orb);
      if (!data) return;
      creature.stopFighting();
      creature.data['boundTo'] = data.owner;
      creature.data['despiseOrb'] = orb.serial;
      creature.data['steeredBy'] = 'despise';
      setOrb(orb, {
        ...data,
        pet: creature.serial,
        anchor: { serial: data.owner },
        conscripted: false,
      });
      const owner = shard.being(data.owner);
      engine.announce('despise.bound', {
        ...(owner ? engine.describe(owner) : {}),
        creature: creature.kind,
        serial: creature.serial,
        power: growthOf(creature)?.power ?? 0,
      });
    }

    function unbind(orb: Thing, told = true): void {
      const data = orbData(orb);
      if (!data) return;
      const pet = data.pet !== undefined ? shard.being(data.pet) : undefined;
      if (pet) {
        delete pet.data['boundTo'];
        delete pet.data['despiseOrb'];
        delete pet.data['steeredBy'];
        if (told && !pet.dead) {
          shard.being(data.owner)?.tellCliloc(1153335, undefined, { args: pet.name }); // You have released control of ~1_NAME~.
          pet.say('* This creature is no longer influenced by a Wisp Orb *');
        }
      }
      if (orb.exists)
        setOrb(orb, { ...data, pet: undefined, conscripted: false, aggression: 'aggressive' });
      if (told) engine.announce('despise.released', { owner: data.owner, serial: data.pet });
    }
    const release = (orb: Thing): void => unbind(orb, true);

    function conscript(orb: Thing, by: Being): void {
      const data = orbData(orb);
      const pet = petOf(orb);
      const growth = pet ? growthOf(pet) : undefined;
      if (!data || !pet || !growth || growth.side !== data.side || growth.power < CONSCRIPT_LEAST)
        return by.tellCliloc(1153311); // The creature under control of your Wisp Orb cannot be conscripted at this time.
      setOrb(orb, { ...data, conscripted: true });
      by.tellCliloc(1153310); // The creature you are controlling will now fight with you when the Call to Arms sounds...
      // Within the minute after a Call to Arms of its side, it answers.
      const battle = battleOf();
      if (
        battle?.phase === 'muster' &&
        battle.side === data.side &&
        !battle.transport.includes(by.serial)
      )
        saveBattle({ ...battle, transport: [...battle.transport, by.serial] });
    }

    function orbLost(orb: Thing, by: Being): void {
      if (orbData(orb)) removeOrb(orb, 1153312); // The Wisp Orb dissolves into aether.
      void by;
    }

    function orbTooltip(orb: Thing): readonly TooltipLine[] {
      const data = orbData(orb);
      if (!data) return [];
      const pet = petOf(orb);
      const lines: TooltipLine[] = [
        { cliloc: 1153329, args: `#${data.side === 'good' ? 1153330 : 1153331}` }, // Alignment: ~1_VAL~
        { cliloc: 1153306, args: String(armyPower(orb)) }, // Army Power: ~1_VAL~
      ];
      if (pet) {
        lines.push({ cliloc: 1153272, args: pet.name }); // Controlling: ~1_VAL~
        lines.push({ cliloc: 1153265, args: anchorName(data) }); // Anchor: ~1_VAL~
        lines.push({ cliloc: 1153260, args: `#${data.leash === 'short' ? 1153262 : 1153263}` }); // Leash: ~1_VAL~
        lines.push({
          cliloc: 1153267,
          args: `#${data.aggression === 'defensive' ? 1153269 : 1153270}`,
        }); // Aggression: ~1_VAL~
      }
      return lines;
    }
    /** An orb's worth to its army: its creature's power, squared. */
    function armyPower(orb: Thing): number {
      const pet = petOf(orb);
      const power = pet ? (growthOf(pet)?.power ?? 0) : 0;
      return power * power;
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      const data = orbData(thing);
      if (!hs() || !data || data.owner !== viewer.serial || !petOf(thing)) return [];
      return [
        { cliloc: 1153284, range: 2, run: () => release(thing) }, // Release
        { cliloc: 1153285, range: 2, run: () => conscript(thing, viewer) }, // Conscript
      ];
    }

    // A possessed creature: it keeps to its anchor, defends its master or goes for the other side.
    function steer(self: Creature): number | undefined {
      const orb = orbOfPet(self);
      const data = orb ? orbData(orb) : undefined;
      if (!orb || !data) {
        delete self.data['steeredBy'];
        delete self.data['boundTo'];
        delete self.data['despiseOrb'];
        return undefined;
      }
      const owner = shard.being(data.owner);
      // Its master away from the game, it waits where it is; ten minutes on, it is its own again.
      if (!owner || owner.gone) {
        const since = Number(self.data['masterAway'] ?? 0);
        if (since === 0) self.data['masterAway'] = now();
        else if (now() - since >= MASTER_AWAY) {
          delete self.data['masterAway'];
          unbind(orb, false);
          return undefined;
        }
        if (self.fighting) self.stopFighting();
        return 1000;
      }
      delete self.data['masterAway'];
      const service = creatures();
      if (!service) return undefined;
      const hue = orbHue(orb, data);
      if (orb.hue !== hue) orb.setHue(hue);
      const anchor = anchorSpot(data) ?? owner;
      const leash = leashOf(data);
      const quick = 240;
      const fight = combat();
      let foe = self.fighting;
      if (
        foe &&
        (foe.dead || !fight?.canFight(self, foe) || foe.distanceTo(anchor) > PERCEPTION + leash)
      )
        foe = undefined;
      if (!foe) {
        const near = engine
          .beingsNear(anchor, PERCEPTION)
          .filter((one) => !one.dead && !one.is(self) && !one.is(owner) && self.lineTo(one))
          .sort((a, b) => self.distanceTo(a) - self.distanceTo(b));
        foe =
          data.aggression === 'aggressive'
            ? near.find(
                (one) =>
                  isBoss(one) ||
                  one.data['despiseWispOf'] !== undefined ||
                  (growthOf(one) !== undefined && growthOf(one)!.side !== growthOf(self)?.side),
              )
            : near.find((one) => one.fighting?.is(self) || one.fighting?.is(owner));
        if (foe) self.attack(foe);
        else if (self.fighting) self.stopFighting();
      }
      if (foe) {
        service.approach(self, foe);
        return quick;
      }
      if (self.distanceTo(anchor) > leash) {
        const far = self.distanceTo(anchor) > 3;
        service.approach(self, anchor as Being, far);
        return far ? quick : 400;
      }
      return 500;
    }

    // ---- the places ----------------------------------------------------------------------------

    function spotIn(rect: Rect): Spot {
      for (let i = 0; i < 50; i++) {
        const at = { map: TRAMMEL, x: rect[0] + random(rect[2]), y: rect[1] + random(rect[3]) };
        const z = engine.standableZ(at);
        if (z !== undefined) return { ...at, z };
      }
      return {
        map: TRAMMEL,
        x: rect[0],
        y: rect[1],
        z: engine.standableZ({ map: TRAMMEL, x: rect[0], y: rect[1] }) ?? 0,
      };
    }
    /** Someone sent somewhere, their possessed creature with them. */
    function send(who: Being, to: Spot, withPet = true): void {
      engine.teleport(who, to);
      const orb = withPet ? orbOf(who) : undefined;
      const pet = orb ? petOf(orb) : undefined;
      if (pet) engine.teleport(pet, to);
    }

    onArrive((who) => {
      if (!hs() || who.map !== TRAMMEL || !within(BOUNDS, who.x, who.y)) {
        // Carried out of Despise, an orb is lost.
        if (who.isPlayer && who.data['despiseHeld'] === true) {
          delete who.data['despiseHeld'];
          const orb = orbOf(who);
          if (orb && !despiseArea(who)) removeOrb(orb, 1153233); // The Wisp Orb dissolves as you leave Despise.
        }
        return;
      }
      const area = areaAt(who.map, who.x, who.y);
      if (!area) return;
      if (who.isPlayer) {
        if (who.isStaff) return;
        who.data['despiseHeld'] = true;
        if (area === 'lower' && !orbOf(who))
          after(1, () => {
            if (despiseArea(who) !== 'lower' || orbOf(who)) return;
            send(who, spotIn(KICK), false);
            who.tellCliloc(1153347); // Without the presence of a Wisp Orb, strong magical forces send you back to whence you came...
          });
        return;
      }
      // No pet or summoned creature but the armies' past the way in.
      if (
        area === 'start' ||
        growthOf(who) ||
        isBoss(who) ||
        who.data['despiseWispOf'] !== undefined
      )
        return;
      if (who.masterSerial === undefined && !who.summoned) return;
      after(0.5, () => {
        if (who.gone || !despiseArea(who) || despiseArea(who) === 'start') return;
        const master = who.master;
        if (who.summoned) {
          engine.remove(who);
          master?.tellCliloc(1153193); // Your summoned creature has been dispelled...
        } else {
          engine.teleport(who, spotIn(KICK));
          master?.tellCliloc(1153192); // Your pet has been teleported outside the Despise dungeon entrance.
        }
      });
    });

    function playerDied(victim: Being): void {
      if (despiseArea(victim) !== 'lower') return;
      const at = { map: victim.map, x: victim.x, y: victim.y, z: victim.z };
      after(1, () => {
        const to = spotIn(KICK);
        const corpse = engine
          .corpses()
          .filter((one) => engine.corpseOf(one)?.owner === victim.serial)
          .find(
            (one) =>
              one.spot && Math.abs(one.spot.x - at.x) <= 1 && Math.abs(one.spot.y - at.y) <= 1,
          );
        corpse?.place(to);
        engine.teleport(victim, to);
        const orb = orbOf(victim);
        const pet = orb ? petOf(orb) : undefined;
        if (pet) pet.slay();
      });
    }

    onLogin((who) => {
      if (!hs() || despiseArea(who) !== 'lower') return;
      const battle = battleOf();
      if (battle?.phase === 'battle' && battle.transport.includes(who.serial)) return;
      const orb = orbOf(who);
      const side = orb ? orbData(orb)?.side : undefined;
      send(who, spotIn(side ? STRONGHOLDS[side] : KICK));
    });

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!hs() || !despiseArea({ map: spot.map ?? 0, x: spot.x, y: spot.y })) return undefined;
      if (how === 'recallFrom' || how === 'teleportFrom' || how === 'teleportTo') return undefined;
      if (how === 'recallTo' || how === 'gateTo') return 'You are not allowed to travel there.';
      return 'Thy spell doth not appear to work...';
    }

    // The orb is one's own: not given, not traded, not put where it is not one's own.
    forbid('put', (by, { thing, into }) => {
      if (!orbData(thing)) return undefined;
      const pack = by.pack;
      const mine =
        'isPlayer' in into
          ? into.is(by)
          : pack !== undefined && (into.serial === pack.serial || into.isWithin(pack));
      return mine ? undefined : 'The wisp orb will not leave your keeping.';
    });
    forbid('trade', (_by, { thing }) =>
      thing && orbData(thing) ? 'The wisp orb will not leave your keeping.' : undefined,
    );
    // Nor are pets called up in Despise.
    forbid('use', (by, thing) =>
      despiseArea(by) &&
      (thing.kind === 'ball of summoning' || thing.kind === 'bracelet of binding')
        ? true
        : undefined,
    );

    function stepGate(gate: Thing, who: Being): void {
      if (!hs() || !who.isPlayer || who.dead) return;
      const to = gate.data['to'] as { x: number; y: number; z: number } | undefined;
      if (!to) return;
      if (Number(who.data['despiseGateAt'] ?? 0) > now()) return;
      who.data['despiseGateAt'] = now() + 2;
      send(who, { map: TRAMMEL, ...to });
      who.sound(0x1fe);
    }

    // ---- the Call to Arms and the Final Battle ---------------------------------------------------

    const battleOf = (): Battle | undefined => store.get<Battle>('battle');
    const saveBattle = (battle: Battle | undefined): void =>
      battle ? store.set('battle', battle) : store.delete('battle');
    const nextCall = (): number => store.get<number>('next') ?? 0;

    function powerOfSide(side: Side): number {
      return orbs()
        .filter((orb) => orbData(orb)?.conscripted && orbData(orb)?.side === side)
        .reduce((sum, orb) => sum + armyPower(orb), 0);
    }
    const playersIn = (...parts: ('start' | 'good' | 'evil' | 'lower')[]): Being[] =>
      shard.players().filter((one) => {
        const area = despiseArea(one);
        return area !== undefined && parts.includes(area);
      });

    function sound(): string {
      const good = powerOfSide('good');
      const evil = powerOfSide('evil');
      store.set('next', clock() + TIMES.check);
      if (good === 0 && evil === 0) return 'Neither army has a conscripted creature.';
      const side: Side =
        good > evil ? 'good' : evil > good ? 'evil' : Math.random() < 0.5 ? 'good' : 'evil';
      const transport: number[] = [];
      for (const who of playersIn('good', 'evil', 'start')) {
        const orb = orbOf(who);
        const data = orb ? orbData(orb) : undefined;
        who.sound(0x66c);
        if (!data || data.side !== side) {
          who.tellCliloc(1153334); // The Call to Arms has sounded, but your forces are not yet strong enough to heed it.
          continue;
        }
        who.tellCliloc(1153332); // The Call to Arms has sounded. The forces of your alignment are strong, and you have been called to battle!
        if (data.conscripted) {
          who.tellCliloc(1153337); // You will be teleported into the depths of the dungeon within 60 seconds...
          transport.push(who.serial);
        } else who.tellCliloc(1153338); // You have under 60 seconds to conscript a creature to answer the Call to Arms...
      }
      saveBattle({ phase: 'muster', side, until: clock() + TIMES.muster, transport });
      engine.announce('despise.called', { side, good, evil });
      return `The Call to Arms sounded for the ${side} army (good ${good}, evil ${evil}).`;
    }

    function callToArms(): string {
      if (!hs()) return "Despise's Final Battle comes with High Seas; this shard's era is earlier.";
      if (battleOf()) return 'A battle is under way already.';
      return sound();
    }

    const lowerSpawners = (side: Side) =>
      engine
        .spawners(TRAMMEL)
        .filter(
          (one) => within(AREAS.lower, one.x, one.y) && DESPISE_KIND.get(one.kind)?.side === side,
        );
    const respawn = (side: Side): void => {
      for (const one of lowerSpawners(side)) creatures()?.clearSpawner?.(one.id);
    };

    function begin(battle: Battle): void {
      const going = battle.transport.filter((serial) => {
        const who = shard.being(serial);
        const orb = who ? orbOf(who) : undefined;
        return (
          who && !who.dead && orb && orbData(orb)?.conscripted && petOf(orb) && despiseArea(who)
        );
      });
      if (going.length === 0) {
        saveBattle(undefined);
        store.set('next', clock() + TIMES.check);
        return;
      }
      const bossOf = other(battle.side);
      const boss = shard.spawn(BOSSES[bossOf].kind, { map: TRAMMEL, ...BOSS_SPOT });
      if (!boss) {
        saveBattle(undefined);
        store.set('next', clock() + TIMES.check);
        return;
      }
      boss.data['wispAt'] = now() + TIMES.wispFirst;
      boss.setHome(boss, 10);
      respawn(bossOf);
      // Those already in the depths go to their stronghold.
      for (const who of playersIn('lower')) {
        send(who, spotIn(STRONGHOLDS[battle.side]));
        who.tellCliloc(1153346); // You are summoned back to your stronghold.
      }
      for (const serial of going) {
        const who = shard.being(serial)!;
        const orb = orbOf(who)!;
        send(who, spotIn(BOSS_ENTRANCE));
        setOrb(orb, { ...orbData(orb)!, anchor: { serial: who.serial } });
        who.tellCliloc(1153280, undefined, { args: 'You!' });
      }
      for (const [seconds, cliloc] of [
        [12, 1153339],
        [24, 1153340],
        [36, 1153341],
      ] as const)
        after(seconds, () => {
          for (const who of playersIn('lower')) who.tellCliloc(cliloc);
        });
      saveBattle({
        phase: 'battle',
        side: battle.side,
        until: clock() + TIMES.deadline,
        transport: going,
        boss: boss.serial,
        fighters: [],
      });
      engine.announce('despise.battle', {
        side: battle.side,
        boss: boss.kind,
        players: going.length,
      });
    }

    function bossSlain(boss: Being, battle: Battle): void {
      for (const who of playersIn('lower')) who.tellCliloc(1153343); // The battle has ended. The battlefield will be cleared in five minutes...
      // Each who fought him, by their creatures, may have an artifact.
      const fought = new Set<number>(battle.fighters ?? []);
      for (const [serial] of harmDone.get(boss.serial) ?? []) {
        const one = shard.being(serial);
        const owner = one ? ownerOf(one) : undefined;
        if (owner) fought.add(owner.serial);
      }
      const luckOf = (who: Being): number => use<LootRevamp>('loot-revamp')?.luckOf(who) ?? 0;
      for (const serial of fought) {
        const who = shard.being(serial);
        if (!who?.isPlayer || who.dead || despiseArea(who) !== 'lower') continue;
        if (Math.random() >= artifactChance(luckOf(who))) continue;
        const kind = pick(ARTIFACTS);
        const made = who.pack?.add(kind, 1) ?? who.bankBox.add(kind, 1);
        if (!made) continue;
        who.tellCliloc(made.isWithin(who.bankBox) ? 1079730 : 1153440); // An artifact has been placed in your backpack!
        engine.announce('despise.artifact', { ...engine.describe(who), artifact: kind });
      }
      if (boss.data['wisp'] !== undefined) {
        const wisp = shard.being(Number(boss.data['wisp']));
        if (wisp && !wisp.dead) wisp.slay();
      }
      saveBattle({ ...battle, phase: 'cleanup', until: clock() + TIMES.loot, boss: undefined });
      engine.announce('despise.slain', {
        boss: boss.kind,
        side: battle.side,
        fighters: fought.size,
      });
    }

    function end(): void {
      const battle = battleOf();
      if (battle?.boss !== undefined) {
        const boss = shard.being(battle.boss);
        if (boss && isBoss(boss)) {
          const wisp =
            boss.data['wisp'] !== undefined ? shard.being(Number(boss.data['wisp'])) : undefined;
          if (wisp) engine.remove(wisp);
          engine.remove(boss);
        }
      }
      const side = battle?.side ?? 'good';
      for (const who of playersIn('lower')) {
        const orb = orbOf(who);
        const own = (orb && orbData(orb)?.side) || side;
        send(who, spotIn(STRONGHOLDS[own]));
        who.tellCliloc(1153346); // You are summoned back to your stronghold.
      }
      saveBattle(undefined);
      store.set('next', clock() + TIMES.check);
      after(10, () => {
        respawn('good');
        respawn('evil');
      });
    }

    every(5, () => {
      if (!hs()) return;
      const battle = battleOf();
      const at = clock();
      if (!battle) {
        if (store.get('placed') !== undefined && at >= nextCall()) {
          const said = sound();
          void said;
        }
        return;
      }
      if (battle.phase === 'muster') {
        if (at >= battle.until) begin(battle);
        return;
      }
      if (battle.phase === 'cleanup') {
        if (at >= battle.until) end();
        return;
      }
      // The battle: the Doom Spell's warning, the Doom, or everyone gone.
      if (!battle.warned && at >= battle.until - TIMES.doomWarning) {
        saveBattle({ ...battle, warned: true });
        for (const who of playersIn('lower'))
          who.tell(
            'The enemy overlord begins to weave a Doom Spell! It will be cast in five minutes.',
          );
      }
      if (at >= battle.until) {
        for (const who of playersIn('lower')) {
          who.tellCliloc(1153348); // You were unable to defeat the enemy overlord in the time allotted. He has activated a Doom Spell!
          if (!who.dead && !who.isStaff) who.slay();
        }
        engine.announce('despise.doom', { side: battle.side });
        after(2, end);
        saveBattle({ ...battle, phase: 'cleanup', until: at + 3 });
        return;
      }
      const boss = battle.boss !== undefined ? shard.being(battle.boss) : undefined;
      if (!boss || boss.dead || !isBoss(boss) || playersIn('lower').length === 0) end();
    });

    // ---- the overlords' lieutenants ---------------------------------------------------------------

    function bossThink(self: Creature): void {
      if (!hs()) return;
      if (wispAlive(self)) return;
      const due = Number(self.data['wispAt'] ?? 0);
      if (due === 0 || now() < due) return;
      self.data['wispAt'] = 0;
      const side = bossSide(self);
      if (!side) return;
      const wisp = self.spawn(BOSSES[side].wisp, { count: 1 })[0];
      if (!wisp) return;
      wisp.data['despiseWispOf'] = self.serial;
      wisp.data['until'] = now() + 90 * 60;
      self.data['wisp'] = wisp.serial;
    }

    function wispThink(self: Creature): void {
      const of = self.data['despiseWispOf'];
      if (of === undefined) return;
      const boss = shard.being(Number(of));
      if (!boss || boss.dead || now() >= Number(self.data['until'] ?? Infinity)) {
        engine.remove(self);
        return;
      }
      // Leashed to its overlord.
      if (self.distanceTo(boss) > WISP_LEASH) {
        self.stopFighting();
        engine.teleport(self, {
          map: boss.map,
          x: boss.x + between(-2, 2),
          y: boss.y + between(-2, 2),
          z: boss.z,
        });
      }
    }

    // ---- the mysterious wisp, the hearts and the shop ------------------------------------------

    const points = (who: Being): number => Number(who.saved['despiseCrystals'] ?? 0);
    /** Every change to someone's points comes through here. */
    function addPoints(who: Being, amount: number): number {
      const now = Math.max(0, points(who) + Math.trunc(amount));
      who.save('despiseCrystals', now);
      return now;
    }

    /** How many hearts a pile is: its amount where its look piles up, else the count it keeps. */
    const heartsIn = (hearts: Thing): number =>
      hearts.stackable ? hearts.amount : Number(hearts.data['hearts'] ?? hearts.amount);
    /** Putrid hearts into someone's pack (at their feet if it is full), onto a pile there already. */
    function giveHearts(to: Being, amount: number): void {
      const pile = to.pack?.contents().find((one) => one.kind === 'putrid heart');
      if (pile && !pile.stackable) return pile.set('hearts', heartsIn(pile) + amount);
      const made = to.pack?.add('putrid heart', amount) ?? to.drop('putrid heart', amount);
      if (made && !made.stackable) made.set('hearts', amount);
    }

    function useHearts(hearts: Thing, by: Being): void {
      if (!hs()) return;
      if (!by.pack || !hearts.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const amount = heartsIn(hearts);
      addPoints(by, amount);
      hearts.remove();
      by.tellCliloc(1153423, undefined, { args: String(amount) }); // You have gained ~1_AMT~ Dungeon Crystal Points of Despise.
    }

    /** How far each player is through the wisp's talk: forgotten as they leave the game. */
    const talking = new Map<number, number>();
    onLogout((who) => void talking.delete(who.serial));
    function wispTalk(wisp: Being, by: Being): void {
      if (!hs() || by.distanceTo(wisp) > 5) return;
      talking.set(by.serial, 1);
      by.tellCliloc(WISP_TALK[0]!.cliloc, wisp);
    }
    function wispHeard(wisp: Being, by: Being, text: string): void {
      const at = talking.get(by.serial);
      if (at === undefined || !by.isPlayer) return;
      const line = WISP_TALK[at];
      if (!line) return void talking.delete(by.serial);
      const said = text.toLowerCase();
      if (!line.words.some((word) => said.includes(word))) return;
      by.tellCliloc(line.cliloc);
      if (at + 1 >= WISP_TALK.length) talking.delete(by.serial);
      else talking.set(by.serial, at + 1);
      void wisp;
    }

    const placed = (): Placed | undefined => store.get<Placed>('placed');
    const stockBox = (): Thing | undefined => {
      const serial = placed()?.stock;
      const box = serial !== undefined ? shard.thing(serial) : undefined;
      return box?.exists ? box : undefined;
    };

    function restock(): number {
      const box = stockBox();
      if (!box) return 0;
      for (const thing of box.contents()) thing.remove();
      const magic = use<MagicItems>('magic-items');
      const revamp = use<LootRevamp>('loot-revamp');
      const weigh = use<{ weightOf(thing: Thing): number }>('imbuing');
      let made = 0;
      for (let i = between(SHOP.count[0], SHOP.count[1]); i > 0; i--) {
        const thing = magic?.make(box, { properties: 1, intensity: [0, 0] });
        if (!thing) continue;
        revamp?.clear(thing);
        let extra = 0;
        if (Math.random() < SHOP.reforgedChance && revamp) {
          const budget = between(SHOP.reforgedBudget[0], SHOP.reforgedBudget[1]);
          revamp.generate(thing, { budget, exact: true });
          extra += Math.trunc(budget / 3);
        } else {
          let properties = between(3, 5);
          if (properties === 5 && Math.random() < SHOP.sixthChance) {
            properties++;
            extra += 100;
          }
          const kind = magic?.kindOf(thing);
          if (kind) magic?.enchant(thing, kind, { properties, intensity: SHOP.intensity }, 0, true);
        }
        const price = Math.trunc((extra + (weigh?.weightOf(thing) ?? 0)) * SHOP.pricePerWeight);
        // What took no magic is not for sale.
        if (price <= 0) {
          thing.remove();
          continue;
        }
        thing.set('despisePrice', price);
        made++;
      }
      store.set(
        'restockAt',
        clock() + between(SHOP.restockMinutes[0], SHOP.restockMinutes[1]) * 60,
      );
      return made;
    }

    function showShop(wisp: Being, by: Being): void {
      if (!hs() || by.dead || by.distanceTo(wisp) > 3) return;
      if (clock() >= Number(store.get('restockAt') ?? 0)) restock();
      const stock = stockBox()?.contents() ?? [];
      const describe = use<ItemProperties>('item-properties');
      const view = {
        points: points(by),
        wares: stock.map((thing) => ({
          serial: thing.serial,
          graphic: thing.graphic,
          hue: thing.hue,
          name: thing.name,
          price: Number(thing.data['despisePrice'] ?? 0),
          about: describe?.describe(thing) || 'No properties.',
        })),
      };
      live<number, ShopPress>(by, {
        state: 0,
        draw: (page) => shopSheet(view, page),
        answer: ({ pressed }) => {
          if ('page' in pressed) return pressed.page;
          buy(by, pressed.buy);
          return undefined;
        },
      });
    }

    function buy(by: Being, serial: number): void {
      const box = stockBox();
      const thing = shard.thing(serial);
      if (!box || !thing?.exists || !thing.isWithin(box))
        return by.tell('This item is no longer available.');
      const cost = Number(thing.data['despisePrice'] ?? 0);
      const have = points(by);
      if (have < cost)
        return by.tell(`You need ${cost - have} more Despise dungeon crystal points for this.`);
      if (!by.pack || !thing.putIn(by.pack))
        thing.place({ map: by.map, x: by.x, y: by.y, z: by.z });
      thing.set('despisePrice', undefined);
      addPoints(by, -cost);
      by.tellCliloc(1153427, undefined, { args: String(cost) }); // You have spent ~1_AMT~ Dungeon Crystal Points of Despise.
      engine.announce('despise.bought', { ...engine.describe(by), cost, graphic: thing.graphic });
    }

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!hs() || target.isPlayer || target.kind !== 'mysteriouswisp') return [];
      return [{ cliloc: 1150143, range: 3, run: () => showShop(target, viewer) }]; // Shop
    }

    function beingTooltip(who: Being): readonly TooltipLine[] {
      const growth = growthOf(who);
      if (!growth) return [];
      const owner = ownerOf(who);
      return [
        ...(owner ? [{ cliloc: 1153303, args: owner.name }] : []), // Controller: ~1_NAME~
        { cliloc: 1153297, args: `${growth.power}\t#${powerLabel(growth.power)}` }, // Power Level: ~1_LEVEL~: ~2_VAL~
      ];
    }

    // ---- placing it, and staff --------------------------------------------------------------------

    function generate(): number {
      if (!hs() || !engine.maps().some((one) => one.id === TRAMMEL && one.open)) return 0;
      if (placed()) return 0;
      const made: Placed = { ankhs: [], scenery: [], gates: [] };
      for (const ankh of ANKHS) {
        const at = { map: TRAMMEL, x: ankh.x, y: ankh.y, z: ankh.z };
        const first = shard.create('despise ankh', at);
        if (!first) continue;
        const [graphic, second] = ankh.side === 'good' ? [0x4, 0x5] : [0x2, 0x3];
        engine.setGraphic(first, graphic);
        first.setFixed(true);
        first.set('side', ankh.side);
        made.ankhs.push(first.serial);
        const other = shard.create(
          second,
          ankh.side === 'good' ? { ...at, x: at.x + 1 } : { ...at, y: at.y - 1 },
        );
        if (other) {
          other.setFixed(true);
          made.scenery.push(other.serial);
        }
      }
      for (const gate of GATES) {
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++) {
            const one = shard.create('despise gate', {
              map: TRAMMEL,
              x: gate.at.x + dx,
              y: gate.at.y + dy,
              z: gate.at.z,
            });
            if (!one) continue;
            one.setFixed(true);
            one.set('to', gate.to);
            if (dx !== 0 || dy !== 0) one.setHidden(true);
            else one.setHue(gate.hue);
            made.gates.push(one.serial);
          }
      }
      const box = shard.create(0x0e75, { map: TRAMMEL, ...WISP_SPOT });
      if (box) {
        box.setFixed(true);
        box.setHidden(true);
        made.stock = box.serial;
      }
      made.spawner = engine.addSpawner({
        kind: 'mysteriouswisp',
        count: 1,
        map: TRAMMEL,
        ...WISP_SPOT,
        range: 0,
        respawnSeconds: 60,
      }).id;
      store.set('placed', made);
      store.set('next', clock() + TIMES.check);
      restock();
      return made.ankhs.length + made.scenery.length + made.gates.length + 2;
    }

    function remove(): number {
      const was = placed();
      if (!was) return 0;
      let taken = 0;
      for (const serial of [
        ...was.ankhs,
        ...was.scenery,
        ...was.gates,
        ...(was.stock !== undefined ? [was.stock] : []),
      ]) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          for (const inside of thing.contents()) inside.remove();
          thing.remove();
          taken++;
        }
      }
      if (was.spawner !== undefined && engine.removeSpawner(was.spawner)) taken++;
      if (battleOf()) end();
      store.delete('placed');
      return taken;
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (action === 'place') {
        const made = generate();
        return made > 0
          ? `Placed ${made} of Despise's things.`
          : "Despise's things stand already, or Trammel is not open.";
      }
      if (action === 'remove') return `Took away ${remove()} of Despise's things.`;
      if (action === 'call') return callToArms();
      if (action === 'end') {
        if (!battleOf()) return 'No battle is under way.';
        end();
        return 'The battle is ended, and everyone in the depths sent to their stronghold.';
      }
      if (action === 'restock') return `The mysterious wisp has ${restock()} things to sell.`;
      if (action === 'points') {
        const serial = Number(body['serial']);
        const amount = Math.max(0, Math.trunc(Number(body['points'])));
        if (!Number.isFinite(serial) || !Number.isFinite(amount))
          return { error: 'Say the serial and the points.' };
        const who = shard.being(serial);
        if (who?.isPlayer) addPoints(who, amount - points(who));
        else {
          const away = engine.character(serial);
          if (!away) return { error: 'There is no such character.' };
          away.save('despiseCrystals', amount);
        }
        return `${shard.nameOf(serial) ?? serial} has ${amount} Dungeon Crystal Points of Despise.`;
      }
      return { error: 'Say the action: place, remove, call, end, restock or points.' };
    }

    function status(): Record<string, unknown> {
      const battle = battleOf();
      const at = clock();
      const army = (side: Side) => {
        const mine = orbs().filter((orb) => orbData(orb)?.side === side);
        return {
          orbs: mine.length,
          possessed: mine.filter((orb) => petOf(orb)).length,
          conscripted: mine.filter((orb) => orbData(orb)?.conscripted).length,
          power: powerOfSide(side),
        };
      };
      const found = battle?.boss !== undefined ? shard.being(battle.boss) : undefined;
      const boss = found && isBoss(found) ? found : undefined;
      return {
        placed: placed() !== undefined,
        armies: { good: army('good'), evil: army('evil') },
        nextCallInSeconds: battle ? null : Math.max(0, Math.round(nextCall() - at)),
        battle: battle
          ? {
              phase: battle.phase,
              side: battle.side,
              secondsLeft: Math.max(0, Math.round(battle.until - at)),
              players: battle.transport.length,
              boss:
                boss && !boss.dead
                  ? {
                      kind: boss.kind,
                      serial: boss.serial,
                      hits: boss.hits,
                      hitsMax: boss.hitsMax,
                      lieutenant: wispAlive(boss),
                    }
                  : null,
            }
          : null,
        orbs: orbs().map((orb) => {
          const data = orbData(orb)!;
          const pet = petOf(orb);
          return {
            owner: shard.nameOf(data.owner) ?? String(data.owner),
            side: data.side,
            conscripted: data.conscripted === true,
            creature: pet
              ? { kind: pet.kind, name: pet.name, power: growthOf(pet)?.power ?? 0 }
              : null,
          };
        }),
        shop: {
          stock: stockBox()?.contents().length ?? 0,
          restockInSeconds: Math.max(0, Math.round(Number(store.get('restockAt') ?? 0) - at)),
        },
      };
    }

    command('despise', {
      access: 'gm',
      usage: 'despise [place|remove|call|end|restock]',
      help: "Despise's revamp: its things placed, the Call to Arms, the battle, the wisp's shop",
      run(by, args) {
        const said = args[0] ? staff(args[0]) : JSON.stringify(status().armies);
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    provide('despise', {
      made,
      wildThink,
      steer,
      bossThink,
      wispThink,
      wispTalk,
      wispHeard,
      useOrb,
      orbLost,
      orbTooltip,
      useHearts,
      useAnkh,
      stepGate,
      points,
      addPoints,
      giveHearts,
      heartsIn,
      growthOf,
      bind,
      conscript,
      release,
      credit,
      callToArms,
      showShop,
      buy,
      stock: () => stockBox()?.contents() ?? [],
      travelForbidden,
      thingMenu,
      menu,
      beingTooltip,
      generate,
      remove,
      staff,
      status,
      describe: (saved) => ({ crystals: Number(saved['despiseCrystals'] ?? 0) }),
    } satisfies Despise);
  },
  {
    since: 'hs',
    about:
      "Despise's revamp (Publish 78, Trammel): the good and evil levels at war, wisp orbs that possess and grow their armies' creatures, the Call to Arms and the Final Battle against Adrian or Andros, putrid hearts spent with the mysterious wisp.",
  },
);
