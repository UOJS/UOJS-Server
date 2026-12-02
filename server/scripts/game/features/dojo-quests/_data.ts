import type { Thing } from '@uojs/server/scripting';

/**
 * What the new samurai's and the new ninja's quests on Malas share
 * (haochi.ts, emino.ts). Not a script itself.
 */

const GEMS = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
];
const random = (n: number): number => Math.floor(Math.random() * n);

/** What Haochi's treasure chest and Emino's katana chest hold: 75 gold bracelets, gold rings and gems, each at random, in place of what was there. */
export function fillTreasure(chest: Thing): void {
  for (const thing of chest.contents()) thing.remove();
  for (let i = 0; i < 75; i++) {
    const roll = random(3);
    chest.add(roll === 0 ? 0x1086 : roll === 1 ? 0x108a : GEMS[random(GEMS.length)]!, 1); // gold bracelet, gold ring, a gem
  }
}

/** The first of a kind in a container, however deep (FindItemByType). */
export function findIn(container: Thing | undefined, kind: string): Thing | undefined {
  if (!container) return undefined;
  for (const thing of container.contents()) {
    if (thing.kind === kind) return thing;
    const found = thing.contents().length > 0 ? findIn(thing, kind) : undefined;
    if (found) return found;
  }
  return undefined;
}
