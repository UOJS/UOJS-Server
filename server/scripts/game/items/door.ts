import { client, item, type Being, type Engine, type Thing } from '@uojs/server/scripting';

/**
 * A door, used, opens or shuts. Every graphic a door can have is one.
 *
 * A house's door opens by the house's rules (game/housing/houses.ts): before
 * Age of Shadows to its keys or from inside, from it to whoever may come in.
 * Without that system, to its owner (and staff) alone. A door
 * left open shuts itself after a while, so that nobody's house, and no
 * town's gate, stands open for good: twenty seconds after it was last
 * opened, so that one shut by hand and opened again has its whole time.
 */
const SHUTS_AFTER_SECONDS = 20;
/** How many times each door has been swung, by its serial: a door shuts itself only if it has not been swung since it was opened. */
const swings = new Map<number, number>();

/** Swings a door; one that is now open shuts itself after a while, unless it is swung again first. */
function swing(engine: Engine, door: Thing): boolean {
  if (!engine.swingDoor(door)) return false;
  const swung = (swings.get(door.serial) ?? 0) + 1;
  swings.set(door.serial, swung);
  if (!engine.doorIsOpen(door)) return true;
  engine.later(SHUTS_AFTER_SECONDS, () => {
    if (swings.get(door.serial) !== swung) return;
    swings.delete(door.serial);
    if (door.exists && engine.doorIsOpen(door)) engine.swingDoor(door);
  });
  return true;
}
const [first = 0x675, ...rest] = client.doors;

export default item('door', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  onUse(door, by) {
    const { engine } = by;
    const house = engine.houseOf(door);
    const rules = engine.service<{
      doorProblem(door: Thing, by: Being): string | number | undefined;
    }>('houses');
    if (house && rules) {
      const problem = rules.doorProblem(door, by);
      if (typeof problem === 'number') return by.tellCliloc(problem);
      if (problem !== undefined) return by.tell(problem);
    } else if (house && house.owner !== by.serial && !by.isStaff)
      return by.tell('This door is locked.');
    // A door a system has locked (the Gauntlet's, while its room is fought) opens to staff alone.
    if (door.data['locked'] === true && !by.isStaff) return by.tellCliloc(502503); // That is locked.
    // The other half of a double door built into a house's design (house-design.ts) swings with it.
    const linked = door.data['link'];
    const link =
      typeof linked === 'number' && house
        ? engine.fittingsOf(house.serial).find((one) => one.serial === linked)
        : undefined;
    if (link && engine.doorIsOpen(link) === engine.doorIsOpen(door)) swing(engine, link);
    swing(engine, door);
  },
});
