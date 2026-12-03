import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * What the factions stand on (game/features/factions/index.ts):
 * each faction's join stone and faction stone in its stronghold, each town's
 * stone and sigil monolith, a monolith in each stronghold for each town, the
 * towns' sigils, silver, and the robe a new member is given.
 */
interface FactionThings {
  useJoinStone(stone: Thing, by: Being): void;
  useFactionStone(stone: Thing, by: Being): void;
  useTownStone(stone: Thing, by: Being): void;
  useSigil(sigil: Thing, by: Being): void;
  sigilTooltip(sigil: Thing): { cliloc: number }[];
  placeTrap(deed: Thing, by: Being): void;
  trapStepped(trap: Thing, who: Being): void;
}
const factions = (by: Being): FactionThings | undefined =>
  by.engine.service<FactionThings>('factions');

const joinStone = item('faction join stone', {
  graphic: 0x0edc,
  onUse: (stone, by) => factions(by)?.useJoinStone(stone, by),
  onLook: (stone) => stone.givenName || 'a faction signup stone',
});

const factionStone = item('faction stone', {
  graphic: 0x0edc,
  onUse: (stone, by) => factions(by)?.useFactionStone(stone, by),
  onLook: (stone) => stone.givenName || 'a faction stone',
});

const townStone = item('faction town stone', {
  graphic: 0x0ede,
  onUse: (stone, by) => factions(by)?.useTownStone(stone, by),
  onLook: (stone) => stone.givenName || 'a faction town stone',
});

const monolith = item('faction monolith', {
  graphic: 0x1183,
  onLook: (stone) => stone.givenName || 'a faction sigil monolith',
});

const sigil = item('faction sigil', {
  graphic: 0x1869,
  onUse: (thing, by) => factions(by)?.useSigil(thing, by),
  // Before Age of Shadows its state is told on a single click, under its name: the tooltip's lines.
  onLook: (thing) => {
    const name = thing.givenName || 'a faction town sigil';
    if (thing.engine.era.atLeast('aos')) return name;
    return [name, ...(thing.engine.service<FactionThings>('factions')?.sigilTooltip(thing) ?? [])];
  },
  tooltip: (thing) => thing.engine.service<FactionThings>('factions')?.sigilTooltip(thing) ?? [],
});

const silver = item('silver', { name: 'silver', graphic: 0x0ef0 });

const robe = item('faction robe', { name: 'a faction robe', graphic: 0x1f03 });

/** A faction's traps, made by its tinkers from deeds and set where the deed is used: each kind only where it may be. */
const TRAPS: readonly (readonly [kind: string, deed: number, trap: number])[] = [
  ['gas', 0x11ab, 0x113c],
  ['explosion', 0x36d2, 0x11c1],
  ['saw', 0x1107, 0x11ac],
  ['spike', 0x11a5, 0x11a0],
];
const trapThings = TRAPS.flatMap(([kind, deed, trap]) => [
  item(`faction ${kind} trap deed`, {
    name: `a faction ${kind} trap deed`,
    graphic: deed,
    onUse: (thing, by) => factions(by)?.placeTrap(thing, by),
  }),
  item(`faction ${kind} trap`, {
    name: `a faction ${kind} trap`,
    graphic: trap,
    onStep: (thing, who) => factions(who)?.trapStepped(thing, who),
  }),
]);

/** Carried at the top of the pack, what takes an enemy faction's trap apart with Remove Trap: twenty-five uses. */
const removalKit = item('faction trap removal kit', {
  name: 'a faction trap removal kit',
  graphic: 0x1ebb,
});

export default [
  joinStone,
  factionStone,
  townStone,
  monolith,
  sigil,
  silver,
  robe,
  ...trapThings,
  removalKit,
];
