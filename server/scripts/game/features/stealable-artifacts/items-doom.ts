import { item, type Being, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { DOOM_DECORATIONS, DOOM_STEALABLE_ARMS, INCENSE, LAMP_POST_HUES } from './_doom.ts';

/**
 * Dungeon Doom's stealable artifacts (game/features/stealable-artifacts/index.ts lays
 * them about the dungeon): decorations of a rarity, which their tooltip
 * says ("artifact rarity ~1_val~", 1061078), each ten stones; the arms and
 * armour of rarity 10 (the Zyronic Claw, Titan's Hammer, Blade of the
 * Righteous and the Inquisitor's Resolution), made as artifacts are; and,
 * from Time of Legends, the incense burner, which its owner lights and puts
 * out by double-clicking it once it is theirs (not while it stands in Doom;
 * locked down in a house, by those the house lets at it, as its lights),
 * "Incense" while it burns, giving light as the client draws its lit look.
 */

const rarity = (value: number) => (): readonly { cliloc: number; args: string }[] => [
  { cliloc: 1061078, args: String(value) }, // artifact rarity ~1_val~
];
const random = (n: number): number => Math.floor(Math.random() * n);

const decoration = (one: (typeof DOOM_DECORATIONS)[number]) =>
  item(one.kind, {
    graphic: one.graphic,
    ...(one.alsoGraphics ? { alsoGraphics: one.alsoGraphics } : {}),
    since: one.since,
    onCreate: (thing: Thing) => {
      if (one.cliloc !== undefined) thing.set('cliloc', one.cliloc);
      thing.set('artifact', true);
      thing.set('weight', 10);
      if (one.kind === 'lamp post artifact' && random(10) === 0)
        thing.setHue(LAMP_POST_HUES[random(LAMP_POST_HUES.length)]!);
    },
    tooltip: rarity(one.rarity),
  });

/** The incense burner lit or put out: the same way turned, the other look. */
function burn(thing: Thing, by: Being): void {
  // Still standing in Doom, it is the dungeon's.
  if (thing.data['stealable'] !== undefined) return;
  const holder = thing.holder;
  if (holder && !holder.is(by)) return;
  if (!holder && thing.spot && by.distanceTo(thing.spot) > 2) return by.tellCliloc(500446); // That is too far away.
  // Locked down in a house, it is for those the house lets at what is locked down there, as its lights are;
  // fixed anywhere else, for staff.
  if (!holder && thing.fixed && !by.isStaff) {
    const house = thing.spot
      ? thing.engine.houseAt({ map: thing.map ?? by.map, ...thing.spot })
      : undefined;
    if (!house) return;
    const houses = thing.engine.service<{
      lockedAccess(by: Being, thing: Thing, level: string): boolean;
    }>('houses');
    if (houses && !houses.lockedAccess(by, thing, 'friend')) return by.tellCliloc(1061637, thing); // You are not allowed to access this.
  }
  const unlit = INCENSE.unlit.indexOf(thing.graphic as (typeof INCENSE.unlit)[number]);
  const lit = INCENSE.lit.indexOf(thing.graphic as (typeof INCENSE.lit)[number]);
  if (unlit >= 0) {
    thing.engine.setGraphic(thing, INCENSE.lit[unlit]!);
    thing.set('cliloc', INCENSE.burning);
  } else if (lit >= 0) {
    thing.engine.setGraphic(thing, INCENSE.unlit[lit]!);
    thing.set('cliloc', INCENSE.cold);
  }
  by.sound(0x47);
}

export default [
  ...DOOM_DECORATIONS.map(decoration),
  ...DOOM_STEALABLE_ARMS.map((one) =>
    item(one.key, {
      graphic: one.graphic,
      since: 'aos',
      onCreate: (thing) => dressArtifact(thing, one),
    }),
  ),
  item('incense burner', {
    graphic: INCENSE.unlit[0],
    alsoGraphics: [INCENSE.unlit[1], ...INCENSE.lit],
    since: 'tol',
    onCreate: (thing) => {
      thing.set('cliloc', INCENSE.cold);
      thing.set('artifact', true);
      thing.set('weight', 10);
    },
    tooltip: rarity(INCENSE.rarity),
    onUse: burn,
  }),
];
