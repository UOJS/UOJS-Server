import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The shields of Order and of Chaos, which the guards of each side hand to
 * members of guilds of that side.
 * Before Age of Shadows each is blessed (kept at death),
 * and taken in hand by a player who is not of a guild of its side it
 * vanishes in a flash. From Age of Shadows on it is a shield like any other.
 */
interface Guilds {
  guildOf(who: Being): { id: string } | undefined;
  details(id: string): { type: 'standard' | 'order' | 'chaos' } | undefined;
}

function shield(name: 'order shield' | 'chaos shield', graphic: number) {
  const side = name === 'order shield' ? 'order' : 'chaos';
  const valid = (thing: Thing, by: Being): boolean => {
    if (thing.engine.era.atLeast('aos') || !by.isPlayer || by.isStaff) return true;
    const guilds = by.engine.service<Guilds>('guilds');
    const id = guilds?.guildOf(by)?.id;
    return id !== undefined && guilds?.details(id)?.type === side;
  };
  return item(name, {
    name,
    graphic,
    everyOne: true,
    onCreate(thing) {
      if (!thing.engine.era.atLeast('aos')) thing.set('blessed', true);
    },
    onEquip(thing, by) {
      if (!thing.engine.era.atLeast('aos') && thing.data['blessed'] !== true)
        thing.set('blessed', true);
      if (valid(thing, by)) return;
      by.effect(0x3728, { speed: 10, duration: 13 });
      thing.remove();
    },
  });
}

export default [shield('order shield', 0x1bc4), shield('chaos shield', 0x1bc3)];
