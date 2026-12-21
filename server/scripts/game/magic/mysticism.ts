import {
  system,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import { previews, selectList, selectionGrid, type Sheet } from '../_ui/index.ts';
import { FIZZLES, transformationProblem } from './_guises.ts';
import { propertiesOf, propertyOf } from '../items/_properties.ts';
import { spellDamageAgainst } from './_spell-focus.ts';
import type { Shape, Transformations } from './transformations.ts';
import { hideBuffs, type BuffIcons } from '../combat/_buff-icons.ts';

/**
 * Mysticism, a mystic's art, from Stygian Abyss on: what its sixteen spells
 * leave on people and things. How a spell of it is cast (Mysticism's roll,
 * the circle's mana, reagents, the better of Focus and Imbuing raising its
 * harm) is the casting path's (magic.ts); what each does is here, and the
 * spells (game/spells/mysticism) ask it. A mystic's power below is their
 * Mysticism and the better of Focus and Imbuing, each in whole points.
 *
 * - Healing Stone: a blessed stone of life force in the mystic's pack (half
 *   again their power), that heals them at most a fifth of their power at
 *   once and gathers its strength again over fifteen seconds (worked out
 *   from when it was last used, so a restart does not weaken it); it cures
 *   poison instead, for twenty-five of its force a level above the least
 *   (a lesser poison for nothing, a lethal one for a hundred). Only its maker may
 *   use it, with a hand free and two seconds between; dropped or given, it
 *   is gone.
 * - Purge Magic: takes one ward at random off its target (Magic Reflection,
 *   Reactive Armor, Protection, a form, a blessing), who cannot be purged
 *   again for a fifteenth of the mystic's power in seconds. From High Seas,
 *   a target with nothing to purge is cursed instead, for a twenty-eighth of
 *   the mystic's power in seconds: they may not cast Purge Magic (1154212)
 *   and cannot be purged, their spells and special moves cost half again,
 *   and the first harm they do, or the curse's end, strikes them for five
 *   chaos a second the curse has lasted; then they cannot be purged for
 *   sixteen seconds.
 * - Enchant: the weapon in hand is given the hit spell its wielder chose,
 *   at a quarter of their power in per cent, for half their power and thirty
 *   seconds more; a mystic of eighty in both may channel spells through it,
 *   one step slower to cast. Not on a weapon with a hit spell of its own, nor
 *   one immolated or consecrated; it ends when the weapon leaves the hand.
 * - Sleep and Mass Sleep: slower to cast (two steps), to recover (three), to
 *   swing (45%), less likely to hit (45%), and only walking, for a
 *   twentieth of the mystic's power and two seconds (three for Mass Sleep),
 *   less a tenth of the sleeper's Resisting Spells. Any harm wakes them, and
 *   they cannot be put to sleep again for a tenth of their Resisting Spells
 *   in seconds; the paralysed cannot be put to sleep.
 * - Stone Form: a form (shared with a necromancer's and an arcanist's, one
 *   at a time): a statue's body, every resistance up by a twenty-fourth of
 *   the mystic's power (at least two) and its most by a forty-eighth (at
 *   least two), a twelfth more harm from their blows, two steps slower to
 *   cast and ten per cent slower to swing. (At first a statue only walked;
 *   the publish of April 2010, Stygian Abyss's own, let it run, so here it
 *   runs.) No poison takes
 *   hold of them, and they shrug off the curses that lower stats, the Poison
 *   spell, Strangle and bleeding as often as their power is of 480 (thirty
 *   fewer under an Evil Omen). Sleep does not take them.
 * - Spell Plague: for eight seconds, each spell that harms its target may set
 *   off a burst of chaos on them, at most three and a second and a half
 *   apart, the first likelier than the next (nine, six and three in ten,
 *   less for a target of seventy Resisting Spells or more), each weaker than
 *   the last (from High Seas three less for each burst before it); one
 *   bursts as it is cast.
 * - Spell Trigger: a spell stone in the pack, of one of eleven spells the
 *   mystic's power reaches (forty for each rank), which casts it at once
 *   with no words and no wait after; it is used up, and its owner waits five
 *   minutes before another. Dropped or given, it is gone.
 * - Cleansing Winds: heals its target and up to three of the mystic's party
 *   within two tiles of them, a quarter of the mystic's power shared out;
 *   cures poison by a chance (healing less, or nothing if it fails), and
 *   lifts curses (healing less the heavier they were).
 * - Animated Weapon and Rising Colossus call up a servant as strong as the
 *   mystic (four places and five).
 *
 * Remove Curse lifts Spell Plague and Sleep too. Offered to the rest of the
 * game as "mysticism".
 */

const HEALING_STONE = 0x4078;
const SPELL_STONE = 0x4079;
const KINDS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];
/** The hit spells Enchant may give, by the name its choice gives them, with the property and the client's words for it. */
export const ENCHANTMENTS: readonly {
  readonly choice: string;
  readonly property: string;
  readonly label: number;
  readonly said: number;
}[] = [
  { choice: 'hit lightning', property: 'hitLightning', label: 1079705, said: 1060423 },
  { choice: 'hit fireball', property: 'hitFireball', label: 1079703, said: 1060420 },
  { choice: 'hit harm', property: 'hitHarm', label: 1079704, said: 1060421 },
  { choice: 'hit magic arrow', property: 'hitMagicArrow', label: 1079706, said: 1060426 },
  { choice: 'hit dispel', property: 'hitDispel', label: 1079702, said: 1060417 },
];
/**
 * What a spell stone may hold, by Spell Trigger's rank of each (it reaches a
 * rank for every forty points of the mystic's power): the client's words for
 * its name and its tooltip, and its scroll's graphic for its picture.
 */
export const TRIGGERED: readonly {
  readonly spell: number;
  readonly name: string;
  readonly rank: number;
  readonly cliloc: number;
  readonly tooltip: number;
}[] = [
  { spell: 678, name: 'Nether Bolt', rank: 1, cliloc: 1031678, tooltip: 1095193 },
  { spell: 679, name: 'Healing Stone', rank: 1, cliloc: 1031679, tooltip: 1095194 },
  { spell: 680, name: 'Purge Magic', rank: 2, cliloc: 1031680, tooltip: 1095195 },
  { spell: 681, name: 'Enchant', rank: 2, cliloc: 1031681, tooltip: 1095196 },
  { spell: 682, name: 'Sleep', rank: 3, cliloc: 1031682, tooltip: 1095197 },
  { spell: 683, name: 'Eagle Strike', rank: 3, cliloc: 1031683, tooltip: 1095198 },
  { spell: 684, name: 'Animated Weapon', rank: 4, cliloc: 1031684, tooltip: 1095199 },
  { spell: 685, name: 'Stone Form', rank: 4, cliloc: 1031685, tooltip: 1095200 },
  { spell: 687, name: 'Mass Sleep', rank: 5, cliloc: 1031687, tooltip: 1095202 },
  { spell: 688, name: 'Cleansing Winds', rank: 6, cliloc: 1031688, tooltip: 1095203 },
  { spell: 689, name: 'Bombard', rank: 6, cliloc: 1031689, tooltip: 1095204 },
];

/**
 * Select Enchant, as the game sends it: the hit spells a weapon may be
 * given, each numbered as the game numbers it (for macros); unanswered, it
 * closes after thirty seconds.
 */
export const enchantSheet = (): Sheet<string> =>
  selectList({
    title: 1080133, // Select Enchant
    entries: ENCHANTMENTS.map((one, i) => ({ value: one.choice, cliloc: one.label, id: i + 1 })),
    closeAfter: 30,
  });

/**
 * Spell Trigger's selection grid, as the game sends it: the spells offered,
 * each numbered from 100 (for macros) with its scroll's picture, ten to a
 * page, and CANCEL numbered 1; unanswered, it closes after thirty seconds.
 */
export const triggerSheet = (offered: typeof TRIGGERED): Sheet<string> =>
  selectionGrid<string, string>({
    look: 'plain',
    at: [60, 36],
    title: 1080151, // Spell Trigger Selection Menu
    cancel: { value: 'cancel', cliloc: 1060051, id: 1 }, // CANCEL
    closeAfter: 30,
    entries: offered.map((one, i) => ({
      value: one.name,
      item: { graphic: 0x2d9e + one.spell - 678, at: [15, 20] as const },
      label: { cliloc: one.cliloc },
      labelWidth: 170,
      tooltip: one.tooltip,
      id: 100 + i,
    })),
  });

previews(
  'select enchant',
  { 'the five hit spells': () => enchantSheet() },
  {
    description:
      "Mysticism's Enchant, from Stygian Abyss: the hit spell the weapon in hand is given.",
    file: import.meta.url,
  },
);
previews(
  'spell trigger',
  {
    'a power of 240: every spell, two pages': () => triggerSheet(TRIGGERED),
    'a power of 80: two ranks': () => triggerSheet(TRIGGERED.filter((one) => one.rank <= 2)),
  },
  {
    description:
      "Mysticism's Spell Trigger, from Stygian Abyss: the spell a spell stone is to hold, by the ranks the mystic's power reaches.",
    file: import.meta.url,
  },
);

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
  setHits(who: Being, hits: number): void;
}
interface Pets {
  summon(
    caster: Being,
    kind: string,
    seconds: number,
    options?: { wild?: boolean; at?: Spot },
  ): Creature | undefined;
  handsFull(master: Being): number;
  readonly hands: number;
}
interface Afflictions {
  cure(who: Being, by?: Being): boolean;
  liftCurses(who: Being): boolean;
}
interface Necromancy {
  omened(who: Being): boolean;
  spendOmen(who: Being): boolean;
  cleanse(who: Being): number;
  resistOf(who: Being): number;
}
interface Specials {
  wounded(who: Being): boolean;
  heal(who: Being): void;
}

/** What is on someone for now, by the art: for staff to see. */
export interface Mystic {
  name: string;
  /** Seconds left, where it runs out. */
  seconds?: number;
  /** How much: the hit spell's chance, a resistance's bonus. */
  amount?: number;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);
/** A mystic's two skills, in whole points: Mysticism, and the better of Imbuing and Focus. */
const skillsOf = (who: Being): [number, number] => [
  Math.trunc(who.skill('Mysticism')),
  Math.trunc(Math.max(who.skill('Imbuing'), who.skill('Focus'))),
];
/** A mystic's power: the two together. */
const powerOf = (who: Being): number => {
  const [prim, sec] = skillsOf(who);
  return prim + sec;
};

export default system(
  'mysticism',
  ({
    engine,
    shard,
    provide,
    use,
    every,
    forbid,
    adjust,
    onDeath,
    onHurt,
    onLogin,
    onLogout,
    onGearChange,
  }) => {
    const now = (): number => engine.now();
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    const combat = (): Combat | undefined => use<Combat>('combat');
    const pets = (): Pets | undefined => use<Pets>('pets');
    const transformations = (): Transformations | undefined =>
      use<Transformations>('transformations');
    /** Resisting Spells, less what an Evil Omen takes off it. */
    const resistOf = (who: Being): number =>
      use<Necromancy>('necromancy')?.resistOf(who) ?? who.skill('Resisting Spells');

    /** Lays properties on someone under a name, or takes them away. */
    const lay = (who: Being, name: string, laid: Record<string, number> | undefined): void => {
      if (laid) who.data[`laid ${name}`] = laid;
      else delete who.data[`laid ${name}`];
      who.recomputeStats();
    };
    /** One kind of harm at random: chaos. */
    const chaos = (): Partial<Record<ResistKind, number>> => ({
      [KINDS[random(KINDS.length)]!]: 100,
    });
    /** Spell Damage Increase, held to fifteen from one player against another (thirty for a mystic who keeps to Mysticism, from High Seas' Publish 71). */
    const sdiOn = (caster: Being, target: Being): number =>
      spellDamageAgainst(
        engine.era,
        caster,
        target,
        'Mysticism',
        propertyOf(caster, 'spellDamage'),
      );

    // ---- things that are not to be passed on: the healing stone and the spell stone

    const ownThing = (thing: Thing): boolean =>
      thing.graphic === HEALING_STONE || thing.graphic === SPELL_STONE;
    const vanish = (by: Being, thing: Thing): string | undefined => {
      if (!ownThing(thing) || by.isStaff) return undefined;
      engine.later(0, () => thing.exists && thing.remove());
      return ' ';
    };
    forbid('drop', (by, thing) => vanish(by, thing));
    forbid('trade', (by, { thing }) => thing && vanish(by, thing));
    forbid('put', (by, { thing, into }) =>
      'graphic' in into && by.pack && into.serial === by.pack.serial
        ? undefined
        : vanish(by, thing),
    );

    /** Every thing of a graphic in someone's pack, however deep. */
    function inPack(who: Being, graphic: number): Thing[] {
      const found: Thing[] = [];
      const search = (container: Thing): void => {
        for (const thing of container.contents()) {
          if (thing.graphic === graphic) found.push(thing);
          if (thing.isContainer) search(thing);
        }
      };
      if (who.pack) search(who.pack);
      return found;
    }

    // ---- Healing Stone --------------------------------------------------------

    /** Who may not use a healing stone again until when. */
    const stoneLocks = new Map<number, number>();
    /**
     * What a stone heals at once now: its strength gathers again over fifteen
     * seconds after each use, a fifteenth of its most each second. Worked out
     * from when it was used (kept on the stone, by the game's clock, which runs
     * on through a restart), so a restart does not leave it weak.
     */
    function healNow(stone: Thing): number {
      const most = Number(stone.data['healMax'] ?? 0);
      const left = Number(stone.data['heal'] ?? 0);
      const used = stone.data['healUsedAt'];
      if (typeof used !== 'number') return left;
      const seconds = Math.min(15, Math.max(0, Math.floor(now() - used)));
      return Math.min(most, left + Math.trunc(most / 15) * seconds);
    }

    function healingStone(caster: Being): void {
      if (!caster.pack) return;
      for (const old of inPack(caster, HEALING_STONE)) old.remove();
      const power = powerOf(caster);
      const force = Math.trunc(power * 1.5);
      const most = Math.trunc(power / 5);
      caster.sound(0x650);
      engine.glow(caster, 0x3779, 1, 15, 0);
      const stone = caster.pack.add('healing stone');
      if (!stone) return;
      stone.set('blessed', true);
      stone.set('caster', caster.serial);
      stone.set('lifeForce', force);
      stone.set('lifeForceMax', force);
      stone.set('heal', most);
      stone.set('healMax', most);
      caster.tellCliloc(1080115); // A Healing Stone appears in your backpack.
    }

    /** Whether someone has a hand free, as a potion asks: not two things in hand, nor a two-handed weapon. */
    function handFree(who: Being): boolean {
      const worn = who.worn();
      const one = worn.find((piece) => piece.layer === 1)?.thing;
      const two = worn.find((piece) => piece.layer === 2)?.thing;
      if (two && who.weapon.thing?.serial === two.serial) return false;
      return !one || !two;
    }

    function useHealingStone(by: Being, stone: Thing): void {
      const n = (key: string): number => Number(stone.data[key] ?? 0);
      if (!stone.holder?.is(by)) return by.tellCliloc(502138); // That is too far away for you to use
      if (n('caster') !== by.serial) return by.tell('That healing stone is not yours to use.');
      if (!handFree(by)) return by.tellCliloc(1080116); // You must have a free hand to use a Healing Stone.
      if (by.hits >= by.hitsMax && !by.poisoned) return by.tellCliloc(1049547); // You are already at full health.
      if ((stoneLocks.get(by.serial) ?? 0) > now()) return by.tellCliloc(1095172); // You must wait a few seconds before using another Healing Stone.
      stoneLocks.set(by.serial, now() + 2);
      let force = n('lifeForce');
      const heal = Math.min(healNow(stone), force);
      if (by.poisoned) {
        // Twenty-five of its force for each level above the least: a lesser poison costs nothing, a lethal one a hundred.
        const needs = Math.min(120, (by.poisonLevel ?? 0) * 25);
        if (n('lifeForceMax') < needs)
          by.tellCliloc(1115265); // Your Mysticism, Focus, or Imbuing Skills are not enough to use the heal stone to cure yourself.
        else if (force < needs) {
          by.tellCliloc(1115264); // Your healing stone does not have enough energy to remove the poison.
          force -= Math.trunc(needs / 3);
        } else {
          use<Afflictions>('afflictions')?.cure(by, by);
          by.tellCliloc(500231); // You feel cured of poison!
          engine.glow(by, 0x373a, 10, 15, 0x1e0);
          force -= needs;
        }
        stone.set('lifeForce', force);
        if (force <= 0) stone.remove();
        return;
      }
      const healed = Math.min(heal, by.hitsMax - by.hits);
      by.heal(healed);
      engine.glow(by, 0x376a, 9, 32, 0x202);
      force -= healed;
      stone.set('lifeForce', force);
      // Its strength comes back over fifteen seconds, a fifteenth each (healNow).
      stone.set('heal', 1);
      stone.set('healUsedAt', now());
      if (force <= 0) {
        by.tellCliloc(1115266); // The healing stone has used up all its energy and has been destroyed.
        stone.remove();
      }
    }

    // ---- Purge Magic ----------------------------------------------------------

    const purged = new Map<number, number>();
    /** Purge Magic's curse, by the cursed one's serial: the mystic who laid it, and when. */
    const purgeCurses = new Map<number, { caster: number; since: number; until: number }>();
    const purgeCursed = (who: Being): boolean => (purgeCurses.get(who.serial)?.until ?? 0) > now();
    /** The curse ends, by the harm its bearer did or by its time: it strikes them for five chaos each second it lasted, and leaves them unpurgeable for sixteen. */
    function endPurgeCurse(who: Being): void {
      const curse = purgeCurses.get(who.serial);
      if (!curse) return;
      purgeCurses.delete(who.serial);
      purged.set(who.serial, now() + 16);
      if (who.gone || who.dead) return;
      const harm = 5 * Math.trunc(now() - curse.since);
      if (harm <= 0) return;
      engine.glow(who, 0x36bd, 20, 10, 0x307);
      combat()?.harm(who, harm, chaos(), shard.being(curse.caster));
    }
    // The first harm a cursed one does ends it.
    onHurt((_who, by, amount) => {
      if (by && amount > 0 && purgeCurses.has(by.serial)) endPurgeCurse(by);
    });
    function purgeProblem(caster: Being, target: Being): string | undefined {
      if (purgeCursed(caster)) {
        caster.tellCliloc(1154212); // You may not use the Purge Magic spell while you are under its curse.
        return ' ';
      }
      if ((purged.get(target.serial) ?? 0) > now() || purgeCursed(target)) {
        caster.tellCliloc(1080119); // Your Purge Magic has been resisted!
        return ' ';
      }
      return undefined;
    }
    /** The wards on someone that Purge Magic may take, each with how it is taken and the words it is named by. */
    function wardsOn(target: Being): { name: string; take: () => void }[] {
      const wards: { name: string; take: () => void }[] = [];
      const ward = (source: string, name: string, icon: Parameters<BuffIcons['hide']>[1]): void => {
        if (!target.resistMod(source)) return;
        wards.push({
          name,
          take: () => {
            // Magic Reflection's pool, from High Seas, goes with it (magic.ts).
            if (source === 'magic reflection')
              use<{ endPool(who: Being): void }>('magic')?.endPool(target);
            target.setResistMod(source, undefined);
            icons()?.hide(target, icon);
          },
        });
      };
      ward('magic reflection', 'magic reflect', 'magic reflection');
      ward('reactive armour', 'reactive armor', 'reactive armor');
      if (target.resistMod('protection')) {
        wards.push({
          name: 'protection',
          take: () => {
            target.setResistMod('protection', undefined);
            target.setSkillMod('protection', 'Resisting Spells', undefined);
            icons()?.hide(target, 'protection', 'arch protection');
          },
        });
      }
      // From Time of Legends, the Barrab and Urali potions of the Myrmidex Threat (game/features/valley-of-eodon/eodonian-potions.ts).
      wards.push(
        ...(engine
          .service<{ purgeable(who: Being): { name: string; take: () => void }[] }>(
            'eodonian-potions',
          )
          ?.purgeable(target) ?? []),
      );
      if (transformations()?.formOf(target) !== undefined)
        wards.push({
          name: 'transformation spell',
          take: () => void transformations()?.undo(target),
        });
      const stats = (['str', 'dex', 'int'] as const).filter(
        (stat) => target.statMod(stat, 'buff') > 0,
      );
      const lift = (stat: 'str' | 'dex' | 'int'): void => target.setStatMod(stat, 'buff', 0);
      if (stats.length === 3 || icons()?.shown(target, 'bless'))
        wards.push({
          name: 'bless',
          take: () => {
            for (const stat of stats) lift(stat);
            target.recomputeStats();
            icons()?.hide(target, 'bless', 'strength', 'agility', 'cunning');
          },
        });
      else
        for (const stat of stats)
          wards.push({
            name: { str: 'strength bonus', dex: 'dexterity bonus', int: 'intelligence bonus' }[
              stat
            ],
            take: () => {
              lift(stat);
              target.recomputeStats();
              icons()?.hide(
                target,
                ({ str: 'strength', dex: 'agility', int: 'cunning' } as const)[stat],
              );
            },
          });
      return wards;
    }
    function purgeMagic(caster: Being, target: Being, resisted: boolean): void {
      if (resisted) {
        target.tellCliloc(501783); // You feel yourself resisting magical energy.
        caster.tellCliloc(1080119); // Your Purge Magic has been resisted!
        return;
      }
      caster.sound(0x655);
      engine.sparkle({ map: target.map, x: target.x, y: target.y, z: target.z }, 0x3728, 0);
      const wards = wardsOn(target);
      const ward = wards[random(wards.length)];
      if (!ward) {
        caster.tellCliloc(1080120); // Your target has no magic that can be purged.
        // From High Seas, nothing to purge leaves them cursed.
        if (engine.era.atLeast('hs')) {
          const seconds = Math.max(1, Math.trunc(powerOf(caster) / 28));
          const curse = { caster: caster.serial, since: now(), until: now() + seconds };
          purgeCurses.set(target.serial, curse);
          engine.later(seconds, () => {
            if (purgeCurses.get(target.serial) === curse) endPurgeCurse(target);
          });
        }
        return;
      }
      ward.take();
      target.tellCliloc(1080117, undefined, { args: ward.name }); // Your ~1_ABILITY_NAME~ has been purged.
      caster.tellCliloc(1080118, undefined, { args: ward.name }); // Your target's ~1_ABILITY_NAME~ has been purged.
      purged.set(target.serial, now() + Math.max(1, Math.trunc(powerOf(caster) / 15)));
    }

    // ---- Enchant --------------------------------------------------------------

    const enchanted = new Map<
      number,
      { weapon: number; property: string; amount: number; channels: boolean; until: number }
    >();
    /** Why the weapon in hand cannot be enchanted now, if it cannot. */
    function enchantProblem(caster: Being): string | undefined {
      const weapon = caster.weapon.thing;
      if (!weapon) return 'You must be holding a weapon.'; // 501078
      if (enchanted.get(caster.serial)?.weapon === weapon.serial)
        return 'This spell is already in effect.'; // 501775
      if (
        use<{ immolated(thing: Thing): boolean }>('spellweaving')?.immolated(weapon) ||
        use<{ consecrates(weapon: Thing): boolean }>('chivalry')?.consecrates(weapon)
      )
        return 'You cannot use this ability while your weapon is enchanted.'; // 1080128
      const own = propertiesOf(weapon);
      if (ENCHANTMENTS.some((one) => (own[one.property] ?? 0) > 0))
        return 'This weapon already has a hit spell effect and cannot be enchanted.'; // 1080127
      return undefined;
    }
    /** Asks what the weapon is to be given, as the client's window has it: answered with the choice, or nothing. */
    function chooseEnchantment(caster: Being, then: (choice: string | undefined) => void): void {
      // Unanswered for thirty seconds, it closes.
      enchantSheet().showThen(caster, (answer) => {
        const chosen = ENCHANTMENTS.find((one) => one.choice === answer?.pressed);
        if (!chosen) caster.tellCliloc(1080132); // You decide not to enchant your weapon.
        then(chosen?.choice);
      });
    }
    function stopEnchant(who: Being, tell: boolean): void {
      if (!enchanted.delete(who.serial)) return;
      lay(who, 'enchant', undefined);
      icons()?.hide(who, 'enchant');
      if (tell && !who.gone) {
        who.tellCliloc(1115273); // The enchantment on your weapon has expired.
        who.sound(0x1e6);
      }
    }
    function enchant(caster: Being, choice: string | undefined): void {
      const chosen = ENCHANTMENTS.find((one) => one.choice === choice);
      const weapon = caster.weapon.thing;
      if (!chosen || !weapon) return caster.tellCliloc(501078); // You must be holding a weapon.
      const problem = enchantProblem(caster);
      if (problem) return caster.tell(problem);
      caster.sound(0x64e);
      engine.glow(caster, 0x36cb, 1, 9, 0);
      const [prim, sec] = skillsOf(caster);
      const amount = Math.trunc((60 * (prim + sec)) / 240);
      const seconds = (prim + sec) / 2 + 30;
      // A mystic of eighty in both may cast through it, a step slower.
      const channels =
        prim >= 80 && sec >= 80 && (propertiesOf(weapon)['spellChanneling'] ?? 0) <= 0;
      const until = now() + seconds;
      enchanted.set(caster.serial, {
        weapon: weapon.serial,
        property: chosen.property,
        amount,
        channels,
        until,
      });
      lay(caster, 'enchant', { [chosen.property]: amount, ...(channels ? { castSpeed: -1 } : {}) });
      // From High Seas' Publish 80, its icon counts it down in the words of the hit spell given, with how much.
      icons()?.show(caster, 'enchant', { seconds, secondary: chosen.said, args: [amount] });
      engine.later(seconds, () => {
        if (enchanted.get(caster.serial)?.until === until) stopEnchant(caster, true);
      });
    }
    onGearChange((who) => {
      const entry = enchanted.get(who.serial);
      if (entry && !who.inHands.some((thing) => thing.serial === entry.weapon))
        stopEnchant(who, true);
    });
    /** Whether a weapon is enchanted now, and so channels spells while it lasts. */
    const channels = (thing: Thing): boolean =>
      [...enchanted.values()].some((one) => one.weapon === thing.serial && one.channels);
    /** Whether a weapon is enchanted now. It cannot be enhanced meanwhile: that is done in the pack, and out of hand it is no longer enchanted. */
    const isEnchanted = (thing: Thing): boolean =>
      [...enchanted.values()].some((one) => one.weapon === thing.serial);

    // ---- Sleep and Mass Sleep -------------------------------------------------

    const asleep = new Map<number, { until: number; mass: boolean }>();
    const sleepImmune = new Map<number, number>();
    const walking = (who: Being): boolean => asleep.has(who.serial);
    /** The pace a sleeper keeps, told to their client: walking, or back to their own (a statue runs: see above). */
    const pace = (who: Being): void => {
      if (who.isPlayer && !who.gone) who.setSpeed(walking(who) ? 'walk' : 'normal');
    };

    function sleepProblem(caster: Being, target: Being): string | undefined {
      if (target.paralyzed) {
        caster.tellCliloc(1080134); // Your target is already immobilized and cannot be slept.
        return ' ';
      }
      if ((sleepImmune.get(target.serial) ?? 0) > now()) {
        caster.tellCliloc(1080135); // Your target cannot be put to sleep.
        return ' ';
      }
      return undefined;
    }
    /** How long a mystic's sleep holds someone: a twentieth of their power and so much more, less a tenth of the sleeper's resistance. */
    const sleepSeconds = (caster: Being, target: Being, more: number): number =>
      powerOf(caster) / 20 + more - resistOf(target) / 10;
    function sleep(caster: Being, target: Being): void {
      engine.harmed(caster, target);
      const seconds = sleepSeconds(caster, target, 2);
      if (seconds <= 0 || stoneResists(target)) {
        caster.tellCliloc(1080136); // Your target resists sleep.
        target.tellCliloc(1080137); // You resist sleep.
        return;
      }
      putToSleep(target, seconds, false);
    }
    function massSleep(caster: Being, around: readonly Being[]): void {
      for (const target of around) {
        if (target.paralyzed || (sleepImmune.get(target.serial) ?? 0) > now()) continue;
        const seconds = sleepSeconds(caster, target, 3);
        engine.harmed(caster, target);
        if (seconds <= 0 || stoneResists(target)) continue;
        putToSleep(target, seconds, true);
      }
    }
    function putToSleep(target: Being, seconds: number, mass: boolean): void {
      const until = now() + seconds;
      target.setFighting(undefined);
      asleep.set(target.serial, { until, mass });
      lay(target, 'sleep', { castSpeed: -2, castRecovery: -3, swingSpeed: -45, hitChance: -45 });
      pace(target);
      icons()?.hide(target, 'sleep', 'mass sleep');
      icons()?.show(target, mass ? 'mass sleep' : 'sleep', { seconds });
      const drift = (): void => {
        if (asleep.get(target.serial)?.until !== until) return;
        if (target.gone || target.dead || now() >= until) return wake(target);
        engine.glow(target, 0x3779, 1, 32, 0);
        engine.later(0.5, drift);
      };
      drift();
    }
    function wake(target: Being): void {
      if (!asleep.delete(target.serial)) return;
      if (target.gone) return;
      lay(target, 'sleep', undefined);
      pace(target);
      icons()?.hide(target, 'sleep', 'mass sleep');
      sleepImmune.set(target.serial, now() + target.skill('Resisting Spells') / 10);
    }
    // Any harm wakes a sleeper.
    onHurt((who) => wake(who));

    // ---- Stone Form -----------------------------------------------------------

    function stoneProblem(caster: Being): string | undefined {
      if ((caster as { flying?: boolean }).flying === true) {
        caster.tellCliloc(1112567); // You are flying.
        return ' ';
      }
      // Cast again, it is undone, whatever else would stand in the way.
      if (transformations()?.formOf(caster) === 'stone form') return undefined;
      const problem = transformationProblem(caster);
      if (problem !== FIZZLES) return problem;
      caster.sound(0x1d6);
      return ' ';
    }
    function stoneForm(caster: Being): void {
      const shared = transformations();
      if (!shared) return;
      if (shared.formOf(caster) === 'stone form') {
        shared.undo(caster);
        return;
      }
      const [prim, sec] = skillsOf(caster);
      const resist = Math.max(2, Math.trunc((prim + sec) / 24));
      const most = Math.max(2, Math.trunc((prim + sec) / 48));
      const harm = Math.max(0, Math.trunc((prim + sec) / 12));
      const shape: Shape = {
        key: 'stone form',
        source: 'mystic form',
        body: 705,
        resists: Object.fromEntries(KINDS.map((kind) => [kind, resist])),
        laid: { castSpeed: -2, swingSpeed: -10, damageIncrease: harm, resistCap: most },
        unseats: true,
        sound: 0x65a,
        // From High Seas' Publish 80 a statue is shown to shrug off most poisons.
        icons: [{ kind: 'poison immunity' }],
        ended: (_serial, who) => {
          if (!who) return;
          icons()?.hide(who, 'stone form');
          pace(who);
        },
      };
      shared.take(caster, shape);
      engine.glow(caster, 0x3728, 1, 13, 0);
      pace(caster);
      icons()?.show(caster, 'stone form', { args: [-10, -2, resist, most, harm] });
    }
    const inStone = (who: Being): boolean => transformations()?.formOf(who) === 'stone form';
    /** Whether a statue shrugs off a curse, Strangle or a bleeding: as often as their power is of 480, thirty fewer under an Evil Omen, which is spent by it. */
    function stoneResists(who: Being): boolean {
      if (!inStone(who)) return false;
      let chance = Math.trunc((powerOf(who) / 480) * 100);
      if (use<Necromancy>('necromancy')?.spendOmen(who)) chance -= 30;
      return chance > random(100);
    }
    // A statue's pace is its own again as they come back into the game.
    onLogin((who) => {
      if (inStone(who)) pace(who);
    });

    // ---- Spell Plague ---------------------------------------------------------

    interface Plague {
      caster: number;
      bursts: number;
      next: number;
      until: number;
    }
    const plagues = new Map<number, Plague[]>();
    function burst(target: Being, caster: Being | undefined, bursts?: number): void {
      if (!caster) return;
      const [prim, sec] = skillsOf(caster);
      let damage = Math.trunc((prim + sec) / 12) + between(1, 6);
      // A later burst is weaker: from High Seas (Publish 69, "Base Damage lowered by 3 for each explosion") three less
      // for each burst before it, the cast's own counting; before, the third burst is halved.
      if (bursts !== undefined && engine.era.atLeast('hs'))
        damage = Math.max(0, damage - 3 * (bursts + 1));
      else if (bursts !== undefined && bursts > 1) damage = Math.trunc(damage / bursts);
      target.sound(0x658);
      engine.glow(target, 0x375a, 1, 17, 0);
      // Publish 96 added SDI to the initial explosion.
      if (bursts !== undefined || engine.era.atLeast('tol'))
        damage = Math.trunc((damage * (100 + sdiOn(caster, target))) / 100);
      if (damage > 0) combat()?.harm(target, damage, chaos(), caster);
    }
    function dropPlague(target: Being, plague: Plague): void {
      const list = plagues.get(target.serial);
      if (!list) return;
      const at = list.indexOf(plague);
      if (at >= 0) list.splice(at, 1);
      if (list.length > 0) return;
      plagues.delete(target.serial);
      if (!target.gone) icons()?.hide(target, 'spell plague');
    }
    function spellPlague(caster: Being, target: Being, resisted: boolean): void {
      if (resisted) {
        target.tellCliloc(1080199); // You resist spell plague.
        caster.tellCliloc(1080200); // Your target resists spell plague.
        return;
      }
      engine.harmed(caster, target);
      caster.sound(0x658);
      engine.glow(target, 0x375a, 1, 17, 0);
      const plague: Plague = { caster: caster.serial, bursts: 0, next: now(), until: now() + 8 };
      const list = plagues.get(target.serial) ?? [];
      list.push(plague);
      plagues.set(target.serial, list);
      icons()?.show(target, 'spell plague', { seconds: 8 });
      engine.later(8, () => dropPlague(target, plague));
      burst(target, caster);
    }
    /** A spell has harmed someone: a plague on them may burst. */
    function spellLanded(target: Being): void {
      const plague = plagues.get(target.serial)?.[0];
      if (!plague || plague.next > now() || target.dead) return;
      // Publish 69: three percentage points per ten skill above 70.
      const less = engine.era.atLeast('hs')
        ? Math.max(0, target.skill('Resisting Spells') - 70) * 0.003
        : 0;
      const chance = [0.9, 0.6, 0.3][plague.bursts] ?? 0;
      if (chance - less <= Math.random()) return;
      plague.next = now() + 1.5;
      burst(target, shard.being(plague.caster), plague.bursts);
      plague.bursts++;
      if (plague.bursts >= 3) dropPlague(target, plague);
    }
    // A spell's harm is reckoned before it lands (a flying one a moment later): marked then, it may set a plague off as it lands.
    const pendingSpell = new Map<number, { from: number; until: number }[]>();
    adjust('spellDamage', (caster, target, damage) => {
      if (plagues.has(target.serial)) {
        const list = pendingSpell.get(target.serial) ?? [];
        list.push({ from: caster.serial, until: now() + 3 });
        pendingSpell.set(target.serial, list);
      }
      return damage;
    });
    adjust('harm', (target, from, damage) => {
      const list = pendingSpell.get(target.serial);
      if (!list || !from) return damage;
      const t = now();
      const at = list.findIndex((one) => one.from === from.serial && one.until > t);
      const kept = list.filter((one, i) => i !== at && one.until > t);
      if (kept.length > 0) pendingSpell.set(target.serial, kept);
      else pendingSpell.delete(target.serial);
      if (at >= 0 && damage > 0) engine.later(0, () => spellLanded(target));
      return damage;
    });

    // ---- Spell Trigger and the spell stone ------------------------------------

    const stoneWaits = new Map<number, number>();
    /** The spells someone's power reaches, as Spell Trigger offers them. */
    const triggerable = (who: Being): typeof TRIGGERED =>
      TRIGGERED.filter((one) => powerOf(who) >= one.rank * 40 && engine.spell(one.spell));
    function chooseTrigger(caster: Being, then: (choice: string | undefined) => void): void {
      const offered = triggerable(caster);
      // Unanswered for thirty seconds, it closes.
      triggerSheet(offered).showThen(caster, (answer) =>
        then(offered.find((one) => one.name === answer?.pressed)?.name),
      );
    }
    function spellTrigger(caster: Being, choice: string | undefined): void {
      const chosen = triggerable(caster).find((one) => one.name === choice);
      if (!chosen || !caster.pack) return;
      for (const old of inPack(caster, SPELL_STONE)) old.remove();
      caster.sound(0x659);
      const stone = caster.pack.add('spell stone');
      if (!stone) return;
      stone.set('blessed', true);
      stone.set('spell', chosen.spell);
      stone.set('spellName', chosen.name);
      caster.tellCliloc(1080165); // A Spell Stone appears in your backpack
    }
    /** A spell stone is used: what it holds is cast at once, unless its owner must wait. */
    function useSpellStone(by: Being, stone: Thing): void {
      if (!stone.holder?.is(by)) return by.tell('That must be in your pack for you to use it.');
      const wait = (stoneWaits.get(by.serial) ?? 0) - now();
      if (wait > 0)
        return by.tellCliloc(1079263, undefined, { args: String(Math.trunc(wait) + 1) }); // You must wait ~1_seconds~ seconds before you can use this item.
      const spell = Number(stone.data['spell'] ?? 0);
      if (!TRIGGERED.some((one) => one.spell === spell)) return void stone.remove();
      use<{
        cast(caster: Being, id: number, scroll?: Thing, options?: { stone?: boolean }): void;
      }>('magic')?.cast(by, spell, stone, { stone: true });
    }
    /** What a stone held has been cast: it is used up, and its caster waits five minutes before another. */
    function stoneUsed(caster: Being, stone: Thing): void {
      stoneWaits.set(caster.serial, now() + 300);
      stone.remove();
    }

    // ---- Cleansing Winds ------------------------------------------------------

    function cleansingWinds(caster: Being, target: Being): void {
      caster.sound(0x64c);
      // Only the caster's party, the caster among them, and only if they are in one.
      const parties = use<{
        membersOf(who: Being): Being[];
        together(who: Being, other: number): boolean;
      }>('parties');
      const others = (parties?.membersOf(caster) ?? [])
        .filter(
          (one) =>
            parties?.together(caster, one.serial) === true &&
            !one.is(target) &&
            !one.dead &&
            one.map === target.map &&
            one.distanceTo(target) <= 2 &&
            engine.forbidden('help', caster, one) === undefined,
        )
        .slice(0, 3);
      const targets = [target, ...others];
      const [prim, sec] = skillsOf(caster);
      const total = Math.trunc((prim + sec) / 4) + between(-3, 3);
      const share = Math.trunc(total / targets.length);
      const selfCast = engine.era.atLeast('hs') && target.is(caster);
      for (const one of targets) {
        engine.helped(caster, one);
        engine.glow(one, 0x3709, 1, 30, 0);
        const potential = selfCast && one.is(caster) ? total : share;
        let heal = potential;
        if (one.poisoned) {
          const level = (one.poisonLevel ?? 0) + 1;
          const chance = Math.trunc(
            (10000 + Math.trunc(((prim + sec) / 2) * 75) - level * 1750) / 100,
          );
          if (chance > random(100) && use<Afflictions>('afflictions')?.cure(one, caster))
            heal -= Math.trunc(potential * level * 0.15);
          else heal = 0;
        }
        const specials = use<Specials>('weapon-abilities');
        const wounded = specials?.wounded(one) === true;
        if (wounded) heal = 0;
        const weight = liftCurses(one, true) + (wounded ? 2 : 0);
        if (wounded) specials?.heal(one);
        if (heal > 0 && weight > 0) {
          heal -= weight * 3;
          heal -= Math.trunc(heal * (weight / 100));
        }
        if (heal > 0) {
          const before = one.hits;
          one.heal(heal);
          // From High Seas' Publish 82, aggression against the creatures the healed is fighting (game/law/crime.ts).
          use<{ healed(healer: Being, patient: Being, amount: number): void }>('law')?.healed(
            caster,
            one,
            one.hits - before,
          );
        }
      }
    }
    /**
     * Lifts the curses that are the art's (Spell Plague, Sleep), and with
     * `all` everyone's as Cleansing Winds does (the stat curses, a
     * necromancer's): how heavy they were, by their weights.
     */
    function liftCurses(who: Being, all = false): number {
      let weight = 0;
      if (asleep.has(who.serial)) {
        wake(who);
        weight += 2;
      }
      if (plagues.has(who.serial)) {
        plagues.delete(who.serial);
        icons()?.hide(who, 'spell plague');
        weight += 4;
      }
      if (!all) return weight;
      const cursed = (['str', 'dex', 'int'] as const).filter(
        (stat) => who.statMod(stat, 'curse') !== 0,
      );
      weight += cursed.length === 3 ? 4 : cursed.length;
      if (cursed.length > 0) use<Afflictions>('afflictions')?.liftCurses(who);
      weight += use<Necromancy>('necromancy')?.cleanse(who) ?? 0;
      return weight;
    }

    // ---- the summonings -------------------------------------------------------

    const freeHands = (caster: Being): number =>
      (pets()?.hands ?? 5) - (pets()?.handsFull(caster) ?? 0);
    /** Why a servant of so many places cannot be called up there, if it cannot. */
    function summonProblem(caster: Being, at: Spot, places: number): string | undefined {
      if (freeHands(caster) < places) {
        caster.tellCliloc(1049645); // You have too many followers to summon that creature.
        return ' ';
      }
      const spot = { map: caster.map, x: at.x, y: at.y, z: at.z ?? caster.z };
      if (caster.isPlayer && engine.standableZ(spot) === undefined)
        return 'That location is blocked.'; // 501942
      return undefined;
    }
    function summonAt(
      caster: Being,
      at: Spot,
      kind: string,
      seconds: number,
    ): Creature | undefined {
      const spot = { map: caster.map, x: at.x, y: at.y, z: at.z ?? caster.z };
      const z = engine.standableZ(spot) ?? spot.z;
      const made = pets()?.summon(caster, kind, seconds, { at: { x: spot.x, y: spot.y, z } });
      if (made) engine.glow(made, 0x3728, 10, 10, 0);
      return made;
    }
    /** An animated weapon, as strong as half the mystic's power, for ten seconds and as many more. */
    function animatedWeapon(caster: Being, at: Spot): void {
      const level = Math.trunc(powerOf(caster) / 2);
      const made = summonAt(caster, at, 'animated weapon', 10 + level);
      if (!made) return;
      made.sound(0x64a);
      made.setBaseStat('str', 10 + level);
      made.setBaseStat('dex', 10 + level);
      made.setHitsMax(20 + Math.trunc((level * 3) / 2));
      made.setHits(made.hitsMax);
      made.setStam(made.stamMax);
      made.setSkill('Resisting Spells', level);
      made.setSkill('Wrestling', level);
      made.setSkill('Tactics', caster.skill('Tactics') / 2);
      made.setSkill('Anatomy', caster.skill('Anatomy') / 2);
      // Its blows by its level: 7 to 8 at the least, 14 to 18 from 120.
      const least = [
        [120, 14],
        [105, 13],
        [90, 12],
        [75, 11],
        [60, 10],
        [45, 9],
        [30, 8],
      ].find(([from]) => level >= from!)?.[1];
      made.setBoost({ ...(made.boost ?? {}), damage: (least ?? 7) - 7 });
    }
    /** A rising colossus, grown by the mystic's Mysticism past 83 and their Focus or Imbuing past 30, for a third of their power in seconds. */
    function risingColossus(caster: Being, at: Spot): void {
      const base = caster.skill('Mysticism');
      const boost = Math.max(caster.skill('Imbuing'), caster.skill('Focus'));
      const level = Math.trunc(base + boost);
      const made = summonAt(caster, at, 'rising colossus', Math.trunc(level / 3));
      if (!made) return;
      made.sound(0x656);
      const stats = Math.trunc((base - 83) / 1.3 + (boost - 30) / 1.3 + 6);
      const hits = Math.trunc((base - 83) * 1.14 + (boost - 30) * 1.03 + 20);
      const skill = boost !== 0 ? (base + boost) / 2 : (base + 20) / 2;
      made.setHitsMax(315 + hits);
      made.setHits(made.hitsMax);
      made.setBaseStat('str', 677 + stats);
      made.setBaseStat('dex', 107 + stats);
      made.setBaseStat('int', 127 + stats);
      for (const name of [
        'Resisting Spells',
        'Tactics',
        'Wrestling',
        'Anatomy',
        'Evaluating Intelligence',
      ])
        made.setSkill(name, skill);
      made.setSkill('Mysticism', base);
      made.setSkill('Focus', caster.skill('Focus'));
      // Its blows, a twelfth to a tenth of the mystic's power (its script's are 16 to 20, of 200).
      made.setBoost({ ...(made.boost ?? {}), damage: Math.trunc(level / 12) - 16 });
      // The greater the mystic's Mysticism, the harder it is to send back.
      made.data['dispel difficulty'] = 91 + Math.max(0, Math.trunc((base - 83) / 5.2));
    }

    // ---- death, leaving, and staff --------------------------------------------

    const forget = (serial: number): void => {
      enchanted.delete(serial);
      asleep.delete(serial);
      plagues.delete(serial);
      pendingSpell.delete(serial);
      purgeCurses.delete(serial);
    };
    onDeath((victim) => {
      stopEnchant(victim, false);
      if (asleep.has(victim.serial)) wake(victim);
      if (plagues.delete(victim.serial)) icons()?.hide(victim, 'spell plague');
      purgeCurses.delete(victim.serial);
    });
    onLogout(({ serial }) => forget(serial));
    // Old marks are let go.
    every(60, () => {
      const t = now();
      for (const map of [purged, sleepImmune, stoneLocks, stoneWaits])
        for (const [serial, until] of map) if (until <= t) map.delete(serial);
    });

    /** What the art has on someone now, for staff: each effect by name, with what is left of it. */
    function effects(who: Being): Mystic[] {
      const t = now();
      const left = (until: number): number => Math.max(0, Math.ceil(until - t));
      const list: Mystic[] = [];
      if (inStone(who))
        list.push({ name: 'Stone Form', amount: Math.max(2, Math.trunc(powerOf(who) / 24)) });
      const sleeping = asleep.get(who.serial);
      if (sleeping)
        list.push({ name: sleeping.mass ? 'Mass Sleep' : 'Sleep', seconds: left(sleeping.until) });
      const plague = plagues.get(who.serial)?.[0];
      if (plague) list.push({ name: 'Spell Plague', seconds: left(plague.until) });
      const enchant = enchanted.get(who.serial);
      if (enchant)
        list.push({
          name: `Enchant (${ENCHANTMENTS.find((one) => one.property === enchant.property)?.choice ?? enchant.property})`,
          seconds: left(enchant.until),
          amount: enchant.amount,
        });
      const curse = purgeCurses.get(who.serial);
      if (curse && curse.until > t)
        list.push({ name: 'Purge Magic curse', seconds: left(curse.until) });
      const immune = purged.get(who.serial);
      if (immune && immune > t) list.push({ name: 'Purge Magic immunity', seconds: left(immune) });
      const wait = stoneWaits.get(who.serial);
      if (wait && wait > t) list.push({ name: 'Spell stone wait', seconds: left(wait) });
      return list;
    }

    // Read again, what was timed by what has been taken down ends here: a sleep, an enchantment.
    for (const who of shard.everyone()) {
      if (who.data['laid sleep']) {
        lay(who, 'sleep', undefined);
        icons()?.hide(who, 'sleep', 'mass sleep');
        pace(who);
      }
      if (who.data['laid enchant']) {
        lay(who, 'enchant', undefined);
        hideBuffs(who, 'enchant');
      }
    }

    provide('mysticism', {
      power: powerOf,
      effects,
      healingStone,
      useHealingStone,
      purgeProblem,
      purgeMagic,
      purgeCursed,
      enchantProblem,
      chooseEnchantment,
      enchant,
      channels,
      isEnchanted,
      sleepProblem,
      sleep,
      massSleep,
      asleep: (who: Being) => asleep.has(who.serial),
      stoneProblem,
      stoneForm,
      stoneResists,
      poisonImmune: inStone,
      spellPlague,
      chooseTrigger,
      spellTrigger,
      useSpellStone,
      stoneUsed,
      cleansingWinds,
      liftCurses: (who: Being) => liftCurses(who),
      // Cleansing Winds' lifting of every curse, for an enchanted apple from Time of Legends: how heavy they were.
      cleanse: (who: Being) => liftCurses(who, true),
      // The art's curses on someone (Sleep, Spell Plague), for an enchanted apple's chance of failing.
      curses: (who: Being) => Number(asleep.has(who.serial)) + Number(plagues.has(who.serial)),
      summonProblem,
      animatedWeapon,
      risingColossus,
      chaos,
    });
  },
  {
    about:
      "Mysticism, a mystic's art, from Stygian Abyss on: what its sixteen spells leave on people and things, the healing stone and the spell stone, and the curses and forms it lays.",
    since: 'sa',
  },
);
